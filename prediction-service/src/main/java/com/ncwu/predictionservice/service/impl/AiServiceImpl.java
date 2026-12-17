package com.ncwu.predictionservice.service.impl;


import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.domain.vo.Result;
import com.ncwu.common.apis.iot_service.IotDataService;
import com.ncwu.predictionservice.agent.WaterAgent;
import com.ncwu.predictionservice.exceptions.ChatException;
import com.ncwu.predictionservice.service.AiService;
import com.ncwu.predictionservice.domain.UsageBO;
import com.ncwu.predictionservice.domain.vo.UsageVO;
import dev.langchain4j.model.chat.ChatLanguageModel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.dubbo.config.annotation.DubboReference;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.TimeUnit;

import static com.ncwu.predictionservice.system.Prompt.waterUseSuggestion;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/3/5
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AiServiceImpl implements AiService {

    private static final int DUBBO_TIMEOUT_MILLIS = 10_000;
    private static final long WATER_USAGE_SUGGESTION_TTL_MINUTES = 30L;
    private static final long WATER_SUGGESTION_LOCK_WAIT_SECONDS = 3L;
    private static final long WATER_SUGGESTION_LOCK_LEASE_SECONDS = 10L;
    private static final long WATER_SUGGESTION_TTL_MINUTES = 10L;
    private static final long DEVICE_SUGGESTION_TTL_SECONDS = 240L;
    private static final long PREDICTION_LOGICAL_EXPIRE_MINUTES = 5L;
    private static final long REGENERATE_LOCK_WAIT_SECONDS = 5L;
    private static final long REGENERATE_LOCK_LEASE_SECONDS = 300L;
    private static final double PERCENT_MULTIPLIER = 100.0;
    private static final String DEFAULT_WATER_SAVING_TIP = "刷牙的时候记得把水龙头关掉哦";

    private final ChatLanguageModel chatLanguageModel;
    private final WaterAgent waterAgent;
    private final RedissonClient redissonClient;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;

    @DubboReference(version = "1.0.0", timeout = DUBBO_TIMEOUT_MILLIS)
    private IotDataService iotDataService;

    String keyPrefix = RedisKeyConstants.WATER_PREDICTION_USAGE_PREFIX;

    @Override
    public Result<UsageVO> predictTomorrowWaterUsage(List<Double> usage, int campus) {
        String json = redisTemplate.opsForValue().get(keyPrefix + campus);

        if (json == null || json.isEmpty()) {
            return generateAndCachePrediction(usage, campus);
        }

        UsageBO usageBO = parseCachedUsage(json);

        if (usageBO != null && !isCacheExpired(usageBO)) {
            return Result.ok(new UsageVO(campus, usageBO.getUsage()));
        }

        if (usageBO != null) {
            regeneratePredictionAsync(campus, usage);
            return Result.ok(new UsageVO(campus, usageBO.getUsage()));
        }

        return generateAndCachePrediction(usage, campus);
    }

    @Override
    public Result<String> suggestionOfWaterUsage() {
        String suggestion = redisTemplate.opsForValue().get(RedisKeyConstants.SUGGESTION);
        if (suggestion == null) {
            RLock lock = redissonClient.getLock(RedisKeyConstants.SUGGESTIONS_LOCK);
            String response;
            try {
                if (lock.tryLock()) {
                    response = chatLanguageModel.chat(waterUseSuggestion);
                    redisTemplate.opsForValue().set(RedisKeyConstants.SUGGESTION, response,
                            WATER_USAGE_SUGGESTION_TTL_MINUTES, TimeUnit.MINUTES);
                } else return Result.ok(DEFAULT_WATER_SAVING_TIP);
            } catch (Exception e) {
                throw new RuntimeException(e);
            } finally {
                if (lock.isHeldByCurrentThread()) {
                    lock.unlock();
                }
            }
            return Result.ok(response);
        } else return Result.ok(suggestion);
    }

    @Override
    public Result<String> suggestionOfWater(int score, double ph, double ch, double th) {
        String cacheKey = RedisKeyConstants.WATER_SUGGESTION;
        String lockKey = RedisKeyConstants.LOCK_PREFIX + cacheKey;

        // 先尝试从缓存获取
        String cachedResult = redisTemplate.opsForValue().get(cacheKey);
        if (cachedResult != null) {
            return Result.ok(cachedResult);
        }

        // 获取分布式锁
        RLock lock = redissonClient.getLock(lockKey);
        try {
            if (lock.tryLock(WATER_SUGGESTION_LOCK_WAIT_SECONDS, WATER_SUGGESTION_LOCK_LEASE_SECONDS, TimeUnit.SECONDS)) {
                try {
                    // 双重检查，防止其他线程已经设置了缓存
                    cachedResult = redisTemplate.opsForValue().get(cacheKey);
                    if (cachedResult != null) {
                        return Result.ok(cachedResult);
                    }
                    // 调用AI API
                    String res = chatLanguageModel
                            .chat("请根据我给你提供的水质信息，作出评价并且给出建议(50字)" +
                                    "：分数：" + score + "ph" + ph + "浊度" + th + "含氯量" + ch);
                    // 缓存结果，设置10分钟过期
                    redisTemplate.opsForValue().set(cacheKey, res, WATER_SUGGESTION_TTL_MINUTES, TimeUnit.MINUTES);
                    return Result.ok(res);
                } finally {
                    if (lock.isHeldByCurrentThread()) {
                        lock.unlock();
                    }
                }
            } else {
                // 获取锁失败，返回默认建议或错误信息
                return Result.fail(null, "系统繁忙，请稍后再试");
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.error("获取锁时被中断: {}", e.getMessage());
            return Result.fail(null, "系统错误，请稍后再试");
        } catch (Exception e) {
            log.error("水质建议生成失败: {}", e.getMessage());
            return Result.fail(null, "服务暂时不可用，请稍后再试");
        }
    }

    @Override
    public Result<String> suggestionOfDevice(Double data) {
        String suggestion = redisTemplate.opsForValue().get(RedisKeyConstants.SUGGESTION_OF_DEVICE_DATA);
        if (suggestion != null) {
            return Result.ok(suggestion);
        } else {
            String res = chatLanguageModel
                    .chat("我给你一个我们系统水质合格率的数据，你来写一句带有情绪价值的评语，不超过20字。水质合格率："
                            + data * PERCENT_MULTIPLIER + "%");
            redisTemplate.opsForValue().set(RedisKeyConstants.SUGGESTION_OF_DEVICE_DATA, res,
                    DEVICE_SUGGESTION_TTL_SECONDS, TimeUnit.SECONDS);
            return Result.ok(res);
        }

    }

    @Override
    public Result<String> chatWithAgent(String input) {
        // Function Calling
        String chat;
        try {
            chat = waterAgent.chat(input);
        } catch (Exception e) {
            log.error("调用模型失败，请稍后重试");
            return Result.fail("调用模型失败，请稍后重试");
        }
        return Result.ok(chat);
    }

    private double getRes(List<Double> usage) {
        try {
            String response = chatLanguageModel.chat(
                    "Predict the next water usage value based on this data: " + usage.toString() +
                            ". Return ONLY a single number without any explanation, text, or formatting. " +
                            "Example response: 209.25"
            );
            return Double.parseDouble(response.trim());
        } catch (NumberFormatException e) {
            log.error("Failed to parse AI response: {}", e.getMessage());
            throw new RuntimeException("Invalid AI response format", e);
        } catch (Exception e) {
            log.error("AI prediction failed: {}", e.getMessage());
            throw new RuntimeException("AI prediction failed", e);
        }
    }

    private Result<UsageVO> generateAndCachePrediction(List<Double> usage, int campus) {
        double predictedValue = getRes(usage);
        UsageBO usageBO = new UsageBO(predictedValue, LocalDateTime.now().plusMinutes(PREDICTION_LOGICAL_EXPIRE_MINUTES));

        try {
            redisTemplate.opsForValue().set(keyPrefix + campus, objectMapper.writeValueAsString(usageBO));
        } catch (JsonProcessingException e) {
            log.error("Failed to cache prediction for campus {}: {}", campus, e.getMessage());
        }

        return Result.ok(new UsageVO(campus, predictedValue));
    }

    private UsageBO parseCachedUsage(String json) {
        try {
            return objectMapper.readValue(json, UsageBO.class);
        } catch (JsonProcessingException e) {
            log.error("Failed to parse cached usage data: {}", e.getMessage());
            return null;
        }
    }

    private boolean isCacheExpired(UsageBO usageBO) {
        return usageBO.getExpireTime().isBefore(LocalDateTime.now());
    }

    @Async
    public void regeneratePredictionAsync(int campus, List<Double> usage) {
        String lockKey = RedisKeyConstants.WATER_USAGE_LOCK_PREFIX + campus;
        RLock lock = redissonClient.getLock(lockKey);
        try {
            if (lock.tryLock(REGENERATE_LOCK_WAIT_SECONDS, REGENERATE_LOCK_LEASE_SECONDS, TimeUnit.SECONDS)) {
                generateAndCachePrediction(usage, campus);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.error("Thread interrupted while trying to acquire lock for campus {}", campus);
        } finally {
            if (lock.isHeldByCurrentThread()) {
                lock.unlock();
            }
        }
    }
}
