package com.ncwu.authservice.util;


import com.ncwu.common.apis.warning_service.EmailServiceInterFace;
import com.ncwu.common.constant.MqTopicConstants;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.enums.UserRoleEnum;
import jakarta.mail.MessagingException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.dubbo.config.annotation.DubboReference;
import org.jspecify.annotations.NonNull;
import org.redisson.api.RRateLimiter;
import org.redisson.api.RateIntervalUnit;
import org.redisson.api.RateType;
import org.redisson.api.RedissonClient;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.apache.rocketmq.spring.core.RocketMQTemplate;

import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/2/11
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class Utils {

    private static final int RANDOM_SUFFIX_LENGTH = 10;
    private static final String DEFAULT_NICKNAME_PREFIX = "User_";
    private static final long EMAIL_LIMITER_PERMITS = 100L;
    private static final long EMAIL_LIMITER_INTERVAL = 1L;
    private static final long VERIFY_CODE_TTL_MINUTES = 5L;
    private static final int VERIFY_CODE_ORIGIN = 100_000;
    private static final int VERIFY_CODE_BOUND = 1_000_000;
    private static final String OAUTH_PASSWORD_CHARS =
            "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*";
    private static final int OAUTH_PASSWORD_LENGTH = 24;
    private static final String OAUTH_PASSWORD_PREFIX = "OAUTH_";

    @DubboReference(version = "1.0.0",interfaceClass = EmailServiceInterFace.class)
    private EmailServiceInterFace emailServiceInterFace;

    private final RocketMQTemplate rocketMQTemplate;

    public static String genUid(int type) {
        String prefix = UserRoleEnum.fromCode(type).getUidPrefix();
        return prefix + UUID.randomUUID().toString().replaceAll("-", "").substring(0, RANDOM_SUFFIX_LENGTH);
    }

    public static String genNickName() {
        return DEFAULT_NICKNAME_PREFIX + UUID.randomUUID().toString().replaceAll("-", "").substring(0, RANDOM_SUFFIX_LENGTH);
    }

    public void sendValidCodeToMail(String toEmail, RedissonClient redissonClient, StringRedisTemplate redisTemplate) {
        RRateLimiter rateLimiter = redissonClient.getRateLimiter(RedisKeyConstants.EMAIL_LIMITER);
        rateLimiter.setRate(RateType.OVERALL, EMAIL_LIMITER_PERMITS, EMAIL_LIMITER_INTERVAL, RateIntervalUnit.SECONDS);
        if (rateLimiter.tryAcquire()) {
            String code = genValidCode();
            try {
                redisTemplate.opsForValue().set(RedisKeyConstants.VERIFY_EMAIL_CODE_PREFIX + toEmail, code, VERIFY_CODE_TTL_MINUTES, TimeUnit.MINUTES);
                emailServiceInterFace.sendVerificationCode(toEmail, code);
            } catch (MessagingException e) {
                // 消息队列通知 - 邮件发送失败时发送到MQ进行重试
                log.error("验证码发送失败，{}，已发送到MQ重试", toEmail);
                rocketMQTemplate.convertAndSend(MqTopicConstants.AUTH_EMAIL_FAILED,
                        java.util.Map.of("email", toEmail, "code", code));
            }
        }
    }

    public static @NonNull String genValidCode() {
        return String.valueOf(ThreadLocalRandom.current().nextInt(VERIFY_CODE_ORIGIN, VERIFY_CODE_BOUND));
    }

    public static String genOAuthPassword() {
        StringBuilder password = new StringBuilder(OAUTH_PASSWORD_LENGTH);
        ThreadLocalRandom random = ThreadLocalRandom.current();
        for (int i = 0; i < OAUTH_PASSWORD_LENGTH; i++) {
            password.append(OAUTH_PASSWORD_CHARS.charAt(random.nextInt(OAUTH_PASSWORD_CHARS.length())));
        }
        return OAUTH_PASSWORD_PREFIX + password;
    }
}
