package com.ncwu.iotdevice.scheduling;

import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.ncwu.common.Constants.DeviceStatus;
import com.ncwu.common.constant.MqTopicConstants;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.domain.bo.ErrorDataMessageBO;
import com.ncwu.iotdevice.config.ServerConfig;
import com.ncwu.iotdevice.domain.entity.VirtualDevice;
import com.ncwu.iotdevice.mapper.DeviceMapper;
import com.ncwu.iotdevice.service.impl.VirtualMeterDeviceServiceImpl;
import com.ncwu.iotdevice.utils.Utils;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.rocketmq.spring.core.RocketMQTemplate;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;


/**
 * 定时任务类
 *
 * @author jingxu
 * @version 1.0.0
 * @since 2025/12/27
 */
@Getter
@Slf4j
@Component
@RequiredArgsConstructor
public class MeterOnLineCheckerTasks {

    private static final int OFFLINE_POOL_SIZE = 7;
    private static final long CHECK_DELAY_MILLIS = 10_000L;
    private static final long SCAN_BATCH_COUNT = 15_000L;
    private static final long OFFLINE_CACHE_TTL_DAYS = 365L;

    ExecutorService pool = Executors.newFixedThreadPool(OFFLINE_POOL_SIZE);

    private final VirtualMeterDeviceServiceImpl virtualMeterDeviceService;
    private final StringRedisTemplate redisTemplate;
    private final DeviceMapper deviceMapper;
    private final RocketMQTemplate rocketMQTemplate;
    private final ServerConfig serverConfig;
    private final Utils utils;

    @Scheduled(fixedDelay = CHECK_DELAY_MILLIS)
    public void checkOnLineDevices() throws InterruptedException {
        Thread.sleep(CHECK_DELAY_MILLIS);
//        检查设备运行控制器
        String s = redisTemplate.opsForValue().get(RedisKeyConstants.SIM_IS_INIT);
        if (s == null || Integer.parseInt(s) == 0) {
            return;
        }
        int meterChecked = Integer.parseInt(Objects.requireNonNull(redisTemplate.opsForValue().get(RedisKeyConstants.SIM_METER_CHECKED)));
        if (meterChecked == 0) {
            return;
        }
        log.info("水表--开始检测");
        String prefix = RedisKeyConstants.ONLINE_MAP;
        long now = System.currentTimeMillis();
        //按量扫描，避免数据量过大产生OOM
        ScanOptions options = ScanOptions.scanOptions().match("*").count(SCAN_BATCH_COUNT).build();
        try (Cursor<Map.Entry<Object, Object>> cursor = redisTemplate.opsForHash().scan(prefix, options)) {
            while (cursor.hasNext()) {
                Map.Entry<Object, Object> entry = cursor.next();
                String deviceId = (String) entry.getKey();
                long lastReportTime = Long.parseLong(entry.getValue().toString());
                //排除未启动的设备和水质传感器
                if (lastReportTime == -1 || deviceId.startsWith(DeviceStatus.DEVICE_PREFIX_WATER_QUALITY)) {
                    continue;
                }
                long i = Long.parseLong(serverConfig.getMeterReportFrequency());
                int n = Math.max(1, serverConfig.getN());
                if (now - lastReportTime > i * n) {
                    processOffline(deviceId);
                }
            }
        } catch (Exception e) {
            log.error("设备下线扫描异常", e);
        }

    }

    /**
     * 设备下线后置处理器
     * <p>
     * 主要是修改数据库状态,并且通知告警服务。
     *
     * @param deviceId 设备编号
     *
     */
    private void processOffline(String deviceId) {
        ErrorDataMessageBO errorDataMessageBO = new ErrorDataMessageBO();
        errorDataMessageBO.setErrorType(DeviceStatus.EVENT_OFFLINE);
        errorDataMessageBO.setLevel(DeviceStatus.LEVEL_WARN);
        errorDataMessageBO.setDeviceId(deviceId);
        errorDataMessageBO.setDesc("设备下线");
        errorDataMessageBO.setDeviceType(DeviceStatus.CATEGORY_METER);
        //发送下线消息
        rocketMQTemplate.convertAndSend(MqTopicConstants.ERROR_DATA, errorDataMessageBO);
        //更新数据库状态,(此时可能缓存中还有此设备的在线信息,也要一并删除)
        pool.submit(() -> {
            LambdaUpdateWrapper<VirtualDevice> updateWrapper = new LambdaUpdateWrapper<VirtualDevice>()
                    .eq(VirtualDevice::getDeviceCode, deviceId)
                    .set(VirtualDevice::getIsRunning, false)
                    .set(VirtualDevice::getStatus, DeviceStatus.OFFLINE);
            deviceMapper.update(updateWrapper);
            
            // 数据库更新完成后，再清理缓存
            redisTemplate.delete(RedisKeyConstants.CACHE_DEVICE_STATUS_PREFIX + deviceId);
            virtualMeterDeviceService.madeSomeLocalCacheInvalidated(List.of(deviceId));
            //在线状态表也要一并清除
            redisTemplate.opsForHash().delete(RedisKeyConstants.ONLINE_MAP, deviceId);
        });
        //在 redis 维护下线缓存列表,为设备后续上线提供方便
        redisTemplate.opsForValue().set(RedisKeyConstants.DEVICE_OFFLINE_PREFIX + deviceId,
                DeviceStatus.OFFLINE_EVENT_FLAG, OFFLINE_CACHE_TTL_DAYS, TimeUnit.DAYS);
    }

}

