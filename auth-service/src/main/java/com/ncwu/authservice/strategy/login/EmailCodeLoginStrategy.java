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
import com.ncwu.authservice.factory.login.LoginStrategy;
import com.ncwu.authservice.mapper.UserMapper;
import com.ncwu.authservice.service.TokenHelper;
import com.ncwu.authservice.service.CodeSender;
import com.ncwu.authservice.util.Utils;
import com.ncwu.common.apis.warning_service.EmailServiceInterFace;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.constant.RegexConstants;
import com.ncwu.common.enums.UserRoleEnum;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.dubbo.config.annotation.DubboReference;
import org.redisson.api.*;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

import static com.ncwu.authservice.util.Utils.genValidCode;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/2/7
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class EmailCodeLoginStrategy implements LoginStrategy, CodeSender {
    //邮箱正则表达式
    private static final Pattern EMAIL_PATTERN = Pattern.compile(RegexConstants.EMAIL_REGEX);
    private static final long USER_INFO_CACHE_BASE_TTL_SECONDS = 300L;
    private static final int USER_INFO_CACHE_JITTER_SECONDS = 60;
    private static final long PHONE_CODE_LIMIT_PERMITS = 1L;
    private static final long PHONE_CODE_LIMIT_INTERVAL_MINUTES = 1L;
    private static final long PHONE_CODE_TTL_MINUTES = 5L;

    @DubboReference(version = "1.0.0", interfaceClass = EmailServiceInterFace.class)
    private EmailServiceInterFace emailServiceInterFace;

    private final UserMapper userMapper;
    private final TokenHelper tokenHelper;
    private final StringRedisTemplate redisTemplate;
    private final List<RBloomFilter<String>> bloomFilters;
    private final ObjectMapper objectMapper;
    private final RedissonClient redissonClient;
    private final Utils utils;
    private RBloomFilter<String> emailBloomFilter;

    //在自动装配完成之后，自动执行
    @PostConstruct
    void init() {
        emailBloomFilter = bloomFilters.getFirst();
    }

    @Override
    public LoginType getType() {
        return LoginType.EMAIL;
    }

    @Override
    public AuthResult login(SignInRequest request) {
        String email = request.getIdentifier();
        String code = request.getCredential();
        // 校验邮箱格式
        //引入布隆过滤器，防止缓存穿透
        boolean contains = emailBloomFilter.contains(email);
        if (!isValidEmail(email) || !contains) {
            log.warn("邮箱验证失败: 格式={}, 布隆过滤器={}", isValidEmail(email), contains);
            return new AuthResult(false);
        }
        //先查询缓存
        String userInfo = redisTemplate.opsForValue().get(RedisKeyConstants.USER_INFO_PREFIX + email);
        if (userInfo != null) {
            try {
                UserInfo info = objectMapper.readValue(userInfo, UserInfo.class);
                return check(info.getStatus(), email, code, info.getUid(), info.getNickName(), info.getUserType(), info.getAvatar());
            } catch (JsonProcessingException e) {
                throw new DeserializationFailedException("反序列化失败");
            }
        } else {
            //查询数据库
            User user = userMapper.selectOne(new LambdaQueryWrapper<User>()
                    .eq(User::getEmail, email)
                    .isNull(User::getGithubId)
                    .select(User::getUid, User::getNickName, User::getUserType, User::getStatus, User::getAvatar)
            );
            if (user == null) {
                return new AuthResult(false);
            }
            UserInfo info = new UserInfo(
                    user.getUserType(),
                    user.getNickName(),
                    user.getUid(),
                    user.getStatus(),
                    null,
                    user.getAvatar()
            );
            String jsonInfo;
            try {
                jsonInfo = objectMapper.writeValueAsString(info);
            } catch (JsonProcessingException e) {
                throw new DeserializationFailedException("序列化异常");
            }
            //写入缓存
            redisTemplate.opsForValue().set(RedisKeyConstants.USER_INFO_PREFIX + email, jsonInfo,
                    USER_INFO_CACHE_BASE_TTL_SECONDS + ThreadLocalRandom.current().nextInt(USER_INFO_CACHE_JITTER_SECONDS), TimeUnit.SECONDS);
            //只查询四个字段
            Integer userType = user.getUserType();
            String nickName = user.getNickName();
            String uid = user.getUid();
            Integer status = user.getStatus();
            String avatar = user.getAvatar();
            return check(status, email, code, uid, nickName, userType, avatar);
        }
    }

    private AuthResult check(Integer status, String email, String code, String uid, String nickName, Integer userType, String avatar) {
        if (!Integer.valueOf(UserRoleEnum.STATUS_ACTIVE).equals(status)) {
            return new AuthResult(false);
        }
        String validCode = redisTemplate.opsForValue().get(RedisKeyConstants.VERIFY_EMAIL_CODE_PREFIX + email);
        if (validCode == null) {
            return new AuthResult(false);
        }
        if (code.equals(validCode)) {
            String token = tokenHelper.genToken(uid, nickName, userType);
            return new AuthResult(true, uid, token, nickName, avatar);
        } else {
            return new AuthResult(false);
        }
    }

    /**
     * 验证邮箱格式是否合法
     *
     * @param email 邮箱地址
     * @return true-合法，false-非法
     */
    private boolean isValidEmail(String email) {
        if (email == null || email.isEmpty()) {
            return false;
        }
        return EMAIL_PATTERN.matcher(email).matches();
    }

    @Override
    public void sendMailCode(String toEmail) {
        utils.sendValidCodeToMail(toEmail, redissonClient, redisTemplate);
    }

    /**
     * 向指定手机号发送SMS消息
     *
     * @param phoneNum 要发送验证码的手机号
     */
    @Override
    public void sendPhoneCode(String phoneNum) {
        String code = genValidCode();
        // 接口防刷 - 每个手机号每分钟最多1次
        String limiterKey = RedisKeyConstants.PHONE_CODE_LIMITER_PREFIX + phoneNum;
        RRateLimiter rateLimiter = redissonClient.getRateLimiter(limiterKey);
        rateLimiter.setRate(RateType.OVERALL, PHONE_CODE_LIMIT_PERMITS, PHONE_CODE_LIMIT_INTERVAL_MINUTES, RateIntervalUnit.MINUTES);
        if (!rateLimiter.tryAcquire()) {
            log.warn("手机号 {} 请求过于频繁", phoneNum);
            return;
        }
        log.debug("手机登陆验证码{}", code);
        redisTemplate.opsForValue().set(RedisKeyConstants.VERIFY_PHONE_CODE_PREFIX + phoneNum, code, PHONE_CODE_TTL_MINUTES, TimeUnit.MINUTES);
    }
}
