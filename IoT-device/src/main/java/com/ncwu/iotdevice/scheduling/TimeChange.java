package com.ncwu.iotdevice.scheduling;


import com.ncwu.common.constant.RedisKeyConstants;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.Objects;

/**
 * 在redis模拟时钟
 *
 * @author jingxu
 * @version 1.0.0
 * @since 2026/1/12
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class TimeChange {
    private static final long TICK_INTERVAL_MILLIS = 5 * 60 * 1000L;
    private static final int TICK_INCREMENT_SECONDS = 5 * 60;
    private static final int SECONDS_PER_DAY = 24 * 60 * 60;
    private static final String NOT_INITIALIZED_FLAG = "0";

    private final StringRedisTemplate redisTemplate;
    //redis 时钟五分钟指针动一次
    @Scheduled(fixedRate = TICK_INTERVAL_MILLIS)
    public void timeChange() {
        if (Objects.requireNonNull(redisTemplate.opsForValue().get(RedisKeyConstants.SIM_IS_INIT)).equals(NOT_INITIALIZED_FLAG)){
            return;
        }
        //读取旧值 time以秒为单位
        int time = Integer.parseInt(Objects.requireNonNull(redisTemplate.opsForValue().get(RedisKeyConstants.SIM_TIME)));
        time += TICK_INCREMENT_SECONDS;
        redisTemplate.opsForValue().set(RedisKeyConstants.SIM_TIME, String.valueOf(time % SECONDS_PER_DAY));
        log.info("修改时间成功,现在是:{}", time);
    }
}
