package com.ncwu.repairservice.tools;

import com.ncwu.common.constant.RedisKeyConstants;
import org.springframework.data.redis.core.StringRedisTemplate;
import java.util.Collection;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/2/6
 */
public class Utils {
    public static boolean isUnValidDeviceId(Collection<String> deviceCode, StringRedisTemplate redisTemplate) {
        return !deviceCode.stream().allMatch(code ->
                Boolean.TRUE.equals(redisTemplate.opsForSet().isMember(RedisKeyConstants.DEVICE_METER, code)) ||
                        Boolean.TRUE.equals(redisTemplate.opsForSet().isMember(RedisKeyConstants.DEVICE_SENSOR, code))
        );
    }
}

