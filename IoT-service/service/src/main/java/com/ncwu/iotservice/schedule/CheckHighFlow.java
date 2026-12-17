package com.ncwu.iotservice.schedule;

import com.influxdb.client.InfluxDBClient;
import com.influxdb.client.QueryApi;
import com.influxdb.query.FluxTable;
import com.ncwu.common.Constants.DeviceStatus;
import com.ncwu.common.constant.InfluxConstants;
import com.ncwu.common.constant.MqTopicConstants;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.constant.WaterThresholdConstants;
import com.ncwu.iotservice.config.ServiceConfig;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.rocketmq.spring.core.RocketMQTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * 定时任务检测是否存在高流量异常
 *
 * @author jingxu
 * @version 1.0.0
 * @since 2026/3/24
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class CheckHighFlow {
    private final StringRedisTemplate redisTemplate;
    private final RocketMQTemplate rocketMQTemplate;
    private final ServiceConfig serviceConfig;
    private final InfluxDBClient influxDBClient;

    private QueryApi queryApi;

    private ScheduledExecutorService scheduler;

    private static final int SCHEDULER_POOL_SIZE = 5;
    private static final long CHECK_PERIOD_SECONDS = 60L;

    @PostConstruct
    public void init() {
        queryApi = influxDBClient.getQueryApi();
        scheduler = Executors.newScheduledThreadPool(SCHEDULER_POOL_SIZE, Thread.ofVirtual().factory());
        scheduler.scheduleAtFixedRate(this::checkHighFlow, 0, CHECK_PERIOD_SECONDS, TimeUnit.SECONDS);
    }

    public void checkHighFlow() {
        Set<Object> ids = redisTemplate.opsForHash().entries(RedisKeyConstants.ONLINE_MAP).keySet();
        StringBuilder deviceFilter = new StringBuilder();
        boolean first = true;
        for (Object id : ids) {
            String deviceId = id.toString();
            if (deviceId.startsWith(DeviceStatus.DEVICE_PREFIX_METER)) {
                if (!first) {
                    deviceFilter.append(" or ");
                }
                deviceFilter.append('r').append(".").append(InfluxConstants.TAG_DEVICE_ID).append(" == ").append('"').append(deviceId).append('"');
                first = false;
            }
        }
        if (deviceFilter.isEmpty()) {
            return;
        }
        String flux = String.format("""
            from(bucket: "%s")
              |> range(start: -1m)
              |> filter(fn: (r) =>
                r._measurement == "%s" and
                r._field == "%s" and
                (%s)
              )
            """, InfluxConstants.DEFAULT_BUCKET, InfluxConstants.MEASUREMENT_WATER_METER,
                InfluxConstants.FIELD_FLOW, deviceFilter);
        try {
            for (FluxTable table : queryApi.query(flux)) {
                for (var record : table.getRecords()) {
                    Double value = record.getValue() != null ? ((Number) record.getValue()).doubleValue() : 0;
                    if (value > WaterThresholdConstants.HIGH_FLOW_THRESHOLD) {
                        Object deviceIdValue = record.getValueByKey(InfluxConstants.TAG_DEVICE_ID);
                        if (deviceIdValue == null) {
                            continue;
                        }
                        String deviceId = String.valueOf(deviceIdValue);
                        log.warn("检测到高流量设备: {}, 流量: {}", deviceId, value);
                        rocketMQTemplate.convertAndSend(MqTopicConstants.ERROR_FLOW, buildHighFlowAlert(deviceId, value));
                    }
                }
            }
        } catch (Exception e) {
            log.error("高流量检测异常: {}", e.getMessage());
        }
    }

    private Object buildHighFlowAlert(String deviceId, double flow) {
        return java.util.Map.of(
                "deviceCode", deviceId,
                "deviceType", DeviceStatus.CATEGORY_METER,
                "alarmType", DeviceStatus.EVENT_HIGH_FLOW,
                "alarmLevel", DeviceStatus.LEVEL_WARN,
                "originalValue", flow,
                "ruleCode", DeviceStatus.REASON_FLOW_MAX_LIMIT,
                "ext", java.util.Map.of("threshold", WaterThresholdConstants.HIGH_FLOW_THRESHOLD)
        );
    }
}
