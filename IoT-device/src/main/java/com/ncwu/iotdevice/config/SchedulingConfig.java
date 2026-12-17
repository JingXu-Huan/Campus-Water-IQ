package com.ncwu.iotdevice.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

/**
 * 这是定时任务配置类
 *
 * @author jingxu
 * @version 1.0.0
 * @since 2025/12/23
 */
@Configuration
public class SchedulingConfig {

    private static final String THREAD_NAME_PREFIX = "My-Scheduling-Pool";
    private static final int SCHEDULER_POOL_SIZE = 5;

    /**
     * 使用自定义线程池
     */
    @Bean
    public ThreadPoolTaskScheduler taskScheduler() {
        ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
        scheduler.setThreadNamePrefix(THREAD_NAME_PREFIX);
        scheduler.setPoolSize(SCHEDULER_POOL_SIZE);
        scheduler.initialize();
        return scheduler;
    }
}