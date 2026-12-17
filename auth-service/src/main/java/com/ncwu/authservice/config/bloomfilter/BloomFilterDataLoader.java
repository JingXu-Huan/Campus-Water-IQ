package com.ncwu.authservice.config.bloomfilter;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.ncwu.authservice.domain.entity.User;
import com.ncwu.authservice.mapper.UserMapper;
import com.ncwu.common.enums.UserRoleEnum;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RBloomFilter;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

@Configuration
@RequiredArgsConstructor
@Slf4j
public class BloomFilterDataLoader {

    private static final long BLOOM_EXPECTED_INSERTIONS = 100_000L;
    private static final double BLOOM_FALSE_PROBABILITY = 0.01;

    private final UserMapper userMapper;
    private final List<RBloomFilter<String>> userBloomFilter;

    @Bean
    public CommandLineRunner loadBloomFilterData() {
        return args -> {
            log.info("开始加载布隆过滤器数据...");
            log.info("布隆过滤器列表大小: {}", userBloomFilter.size());
                RBloomFilter<String> emailBloomFilter = userBloomFilter.getFirst();
                RBloomFilter<String> phoneBloomFilter = userBloomFilter.get(1);
                RBloomFilter<String> uidBloomFilter = userBloomFilter.get(2);
                // 清空布隆过滤器
                emailBloomFilter.delete();
                phoneBloomFilter.delete();
                uidBloomFilter.delete();
                // 重新初始化布隆过滤器
                emailBloomFilter.tryInit(BLOOM_EXPECTED_INSERTIONS, BLOOM_FALSE_PROBABILITY);
                phoneBloomFilter.tryInit(BLOOM_EXPECTED_INSERTIONS, BLOOM_FALSE_PROBABILITY);
                uidBloomFilter.tryInit(BLOOM_EXPECTED_INSERTIONS, BLOOM_FALSE_PROBABILITY);
                // 查询所有有效用户（只查询一次）
                List<User> allUsers = userMapper.selectList(new LambdaQueryWrapper<User>()
                                .eq(User::getStatus, UserRoleEnum.STATUS_ACTIVE));
                log.info("找到 {} 个有效用户", allUsers.size());
                // 分别添加到不同的布隆过滤器
                allUsers.forEach(user -> {
                    if (user.getEmail() != null) {
                        emailBloomFilter.add(user.getEmail());
                        log.info("添加邮箱到布隆过滤器: {}", user.getEmail());
                    }
                    if (user.getPhoneNum() != null) {
                        phoneBloomFilter.add(user.getPhoneNum());
                        log.info("添加手机号到布隆过滤器: {}", user.getPhoneNum());
                    }
                    if (user.getUid() != null) {
                        uidBloomFilter.add(user.getUid());
                        log.info("添加UID到布隆过滤器: {}", user.getUid());
                    }
                });
                log.info("邮箱布隆过滤器当前元素数量: {}", emailBloomFilter.count());
                log.info("手机号布隆过滤器当前元素数量: {}", phoneBloomFilter.count());
                log.info("UID布隆过滤器当前元素数量: {}", uidBloomFilter.count());
                log.info("Redis 布隆过滤器数据加载完成");
        };
    }
}
