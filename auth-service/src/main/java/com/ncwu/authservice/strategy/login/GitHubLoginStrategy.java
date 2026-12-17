package com.ncwu.authservice.strategy.login;


import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ncwu.authservice.domain.VO.AuthResult;
import com.ncwu.authservice.domain.enums.LoginType;
import com.ncwu.authservice.domain.DTO.SignInRequest;
import com.ncwu.authservice.domain.entity.User;
import com.ncwu.authservice.domain.BO.UserInfo;
import com.ncwu.authservice.exception.DeserializationFailedException;
import com.ncwu.authservice.exception.GitHubOAuthException;
import com.ncwu.authservice.factory.login.LoginStrategy;
import com.ncwu.authservice.mapper.UserMapper;
import com.ncwu.authservice.service.GitHubOAuthService;
import com.ncwu.authservice.service.TokenHelper;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.enums.UserRoleEnum;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;

import static com.ncwu.authservice.util.Utils.genOAuthPassword;
import static com.ncwu.authservice.util.Utils.genUid;

/**
 * GitHub登录策略
 *
 * @author jingxu
 * @version 1.0.0
 * @since 2026/2/7
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class GitHubLoginStrategy implements LoginStrategy {

    private final GitHubOAuthService gitHubOAuthService;
    private final UserMapper userMapper;
    private final TokenHelper tokenHelper;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;
    private final BCryptPasswordEncoder passwordEncoder;

    @Override
    public LoginType getType() {
        return LoginType.GITHUB;
    }

    @Override
    public AuthResult login(SignInRequest request) {
        //注意 使用oauth登录不用传递 request.getIdentifier();
        String code = request.getCredential();
        if (code == null || code.trim().isEmpty()) {
            log.warn("GitHub登录失败: 授权码为空");
            return new AuthResult(false);
        }

        try {
            // 1. 使用授权码获取访问令牌
            String accessToken = gitHubOAuthService.getAccessToken(code);
            log.debug("Got access token for GitHub login");

            // 2. 使用访问令牌获取用户信息
            GitHubOAuthService.GitHubUserInfo gitHubUser = gitHubOAuthService.getUserInfo(accessToken);
            log.debug("Got user info: id={}, login={}, email={}", gitHubUser.getId(), gitHubUser.getLogin(), gitHubUser.getEmail());

            if (gitHubUser.getId() == null) {
                log.warn("GitHub登录失败: 无法获取用户信息");
                return new AuthResult(false);
            }
            String githubId = gitHubUser.getId().toString();

            // 3. 查询用户是否已绑定GitHub账号
            log.debug("Looking for user with GitHub ID: {}", githubId);
            User user = findUserByGithubId(githubId);

            if (user == null) {
                log.debug("User not found, creating new user");
                // 用户未绑定GitHub，创建新用户
                return handleNewGitHubUser(gitHubUser);
            }

            log.debug("Found existing user: {}", user.getUid());
            // 4. 验证用户状态并生成令牌
            return authenticateUser(user);

        } catch (GitHubOAuthException e) {
            log.error("GitHub OAuth认证失败: {}", e.getMessage());
            return new AuthResult(false);
        } catch (Exception e) {
            log.error("GitHub登录过程中发生异常", e);
            return new AuthResult(false);
        }
    }

    private static final long OAUTH_USER_CACHE_BASE_TTL_SECONDS = 300L;
    private static final int OAUTH_USER_CACHE_JITTER_SECONDS = 30;

    /**
     * 根据 GitHub ID查找用户
     */
    private User findUserByGithubId(String githubId) {
        // 先查询缓存
        String userInfo = redisTemplate.opsForValue().get(RedisKeyConstants.USER_INFO_GITHUB_PREFIX + githubId);
        if (userInfo != null) {
            try {
                UserInfo info = objectMapper.readValue(userInfo, UserInfo.class);
                return userMapper.selectOne(new LambdaQueryWrapper<User>()
                        .eq(User::getUid, info.getUid())
                        .select(User::getUid, User::getNickName, User::getUserType, User::getStatus));
            } catch (JsonProcessingException e) {
                log.error("反序列化GitHub用户缓存失败", e);
                throw new DeserializationFailedException("反序列化失败");
            }
        }
        // 查询数据库
        User user = userMapper.selectOne(new LambdaQueryWrapper<User>()
                .eq(User::getGithubId, githubId)
                .select(User::getUid, User::getNickName, User::getUserType, User::getStatus,User::getAvatar));
        if (user != null) {
            // 缓存用户信息
            UserInfo info = new UserInfo(
                    user.getUserType(),
                    user.getNickName(),
                    user.getUid(),
                    user.getStatus(),
                    null,
                    user.getAvatar()
            );
            try {
                String jsonInfo = objectMapper.writeValueAsString(info);
                redisTemplate.opsForValue().set(RedisKeyConstants.USER_INFO_GITHUB_PREFIX + githubId, jsonInfo,
                        OAUTH_USER_CACHE_BASE_TTL_SECONDS + ThreadLocalRandom.current().nextInt(OAUTH_USER_CACHE_JITTER_SECONDS), TimeUnit.SECONDS);
            } catch (JsonProcessingException e) {
                log.error("序列化GitHub用户缓存失败", e);
            }
        }

        return user;
    }

    /**
     * 处理新的GitHub用户
     */
    private AuthResult handleNewGitHubUser(GitHubOAuthService.GitHubUserInfo githubUser) {
        // 自动创建新用户
        log.info("GitHub用户 {} 未绑定系统账号，自动创建新用户", githubUser.getLogin());

        try {
            User newUser = new User();
            newUser.setNickName(githubUser.getLogin());
            newUser.setEmail(githubUser.getEmail());
            newUser.setPhoneNum(null);
            newUser.setGithubId(githubUser.getId().toString());
            //生成Uid并保存
            newUser.setUid(genUid(UserRoleEnum.CODE_USER));
            newUser.setUserType(UserRoleEnum.CODE_USER); // 普通用户
            newUser.setStatus(UserRoleEnum.STATUS_ACTIVE);   // 正常状态
            // 生成OAuth用户的随机密码
            String randomPassword = genOAuthPassword();
            newUser.setPassword(passwordEncoder.encode(randomPassword));
            // 保存用户到数据库
            int result = userMapper.insert(newUser);
            if (result <= 0) {
                log.error("创建GitHub用户失败");
                return new AuthResult(false);
            }
            log.info("GitHub用户 {} 创建成功，UID: {}", githubUser.getLogin(), newUser.getUid());
            // 生成登录令牌
            String token = tokenHelper.genToken(newUser.getUid(), newUser.getNickName(), newUser.getUserType());
            return new AuthResult(true, newUser.getUid(), token, newUser.getNickName(), newUser.getAvatar());
        } catch (Exception e) {
            log.error("创建GitHub用户时发生异常", e);
            return new AuthResult(false);
        }
    }

    /**
     * 认证用户并生成令牌
     */
    private AuthResult authenticateUser(User user) {
        String uid = user.getUid();
        String nickName = user.getNickName();
        Integer status = user.getStatus();
        if (!Integer.valueOf(UserRoleEnum.STATUS_ACTIVE).equals(status)) {
            log.warn("用户 {} 状态异常: {}", uid, status);
            return new AuthResult(false);
        }
        String token = tokenHelper.genToken(uid, nickName, user.getUserType());
        log.info("GitHub用户 {} 登录成功", uid);
        return new AuthResult(true, uid, token, nickName, user.getAvatar());
    }
}
