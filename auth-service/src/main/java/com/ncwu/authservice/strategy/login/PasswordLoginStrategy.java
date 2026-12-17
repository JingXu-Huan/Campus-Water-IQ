package com.ncwu.authservice.strategy.login;


import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ncwu.authservice.domain.VO.AuthResult;
import com.ncwu.authservice.domain.BO.UserInfo;
import com.ncwu.authservice.domain.enums.LoginType;
import com.ncwu.authservice.domain.DTO.SignInRequest;
import com.ncwu.authservice.domain.entity.User;
import com.ncwu.authservice.exception.DeserializationFailedException;
import com.ncwu.authservice.factory.login.LoginStrategy;
import com.ncwu.authservice.mapper.UserMapper;
import com.ncwu.authservice.service.TokenHelper;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.enums.UserRoleEnum;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.NonNull;
import org.redisson.api.RBloomFilter;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/2/7
 */
@Component
@RequiredArgsConstructor
public class PasswordLoginStrategy implements LoginStrategy {

    private static final long USER_INFO_CACHE_BASE_TTL_SECONDS = 300L;
    private static final int USER_INFO_CACHE_JITTER_SECONDS = 60;

    private final List<RBloomFilter<String>> bloomFilters;
    private RBloomFilter<String> passwordBloomFilter;
    private final UserMapper userMapper;
    private final TokenHelper tokenHelper;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @PostConstruct
    void init() {
        passwordBloomFilter = bloomFilters.getLast();
    }

    @Override
    public LoginType getType() {
        return LoginType.PASSWORD;
    }

    @Override
    public AuthResult login(SignInRequest request) {
        String uid = request.getIdentifier();
        String password = request.getCredential();
        if (!passwordBloomFilter.contains(uid)) {
            return new AuthResult(false);
        }
        //查询缓存
        String jsonInfo = redisTemplate.opsForValue().get(RedisKeyConstants.USER_INFO_PREFIX + uid);
        UserInfo userInfo;
        if (jsonInfo != null) {
            try {
                userInfo = objectMapper.readValue(jsonInfo, UserInfo.class);
            } catch (JsonProcessingException e) {
                throw new DeserializationFailedException("反序列化失败");
            }
            if (userInfo != null) {
                return getAuthResult(userInfo.getNickName(), userInfo.getPassword(),
                        userInfo.getUserType(), userInfo.getStatus(), password, uid, userInfo.getAvatar());
            }
        } else {
            User user = userMapper.selectOne(new LambdaQueryWrapper<User>()
                    .eq(User::getUid, uid)
                    .select(User::getPassword, User::getStatus, User::getUserType, User::getNickName, User::getAvatar));
            if (user == null) {
                return new AuthResult(false);
            } else {
                try {
                    redisTemplate.opsForValue().set(RedisKeyConstants.USER_INFO_PREFIX + uid, objectMapper.writeValueAsString(user),
                            USER_INFO_CACHE_BASE_TTL_SECONDS + ThreadLocalRandom.current().nextInt(USER_INFO_CACHE_JITTER_SECONDS), TimeUnit.SECONDS);
                } catch (JsonProcessingException e) {
                    throw new DeserializationFailedException("序列化异常");
                }
            }
            String nickName = user.getNickName();
            Integer userType = user.getUserType();
            Integer status = user.getStatus();
            String validPwd = user.getPassword();
            String avatar = user.getAvatar();
            return getAuthResult(nickName, validPwd, userType, status, password, uid, avatar);
        }
        return new AuthResult(false);
    }

    private @NonNull AuthResult getAuthResult(String nickName, String validPwd,
                                              Integer userType, Integer status, String password, String uid, String avatar) {
        // 调试日志
        System.out.println("=== 登录调试 ===");
        System.out.println("前端密码: [" + password + "]");
        System.out.println("数据库哈希: [" + validPwd + "]");
        System.out.println("userType: " + userType + ", status: " + status);
        
        if (!Integer.valueOf(UserRoleEnum.STATUS_ACTIVE).equals(status)) {
            //账号不正常
            return new AuthResult(false);
        }
        if (!passwordEncoder.matches(password, validPwd)) {
            System.out.println("BCrypt 匹配失败!");
            return new AuthResult(false);
        }
        System.out.println("登录成功!");
        System.out.println("================");
        String token = tokenHelper.genToken(uid, nickName, userType);
        return new AuthResult(true, uid, token, nickName, avatar);
    }
}
