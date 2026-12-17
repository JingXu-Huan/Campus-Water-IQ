package com.ncwu.authservice.config.bloomfilter;

import com.ncwu.common.constant.RedisKeyConstants;
import lombok.RequiredArgsConstructor;
import org.redisson.api.RBloomFilter;
import org.redisson.api.RedissonClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

@Configuration
@RequiredArgsConstructor
public class RedisBloomFilterConfig {

    private final RedissonClient redissonClient;

    @Bean
    public List<RBloomFilter<String>> userBloomFilter() {
        RBloomFilter<String> emailBloomFilter = redissonClient.getBloomFilter(RedisKeyConstants.EMAIL_BLOOM_FILTER);
        RBloomFilter<String> phoneBloomFilter = redissonClient.getBloomFilter(RedisKeyConstants.PHONE_BLOOM_FILTER);
        RBloomFilter<String> uidBloomFilter = redissonClient.getBloomFilter(RedisKeyConstants.UID_BLOOM_FILTER);
        return List.of(emailBloomFilter, phoneBloomFilter, uidBloomFilter);
    }
}