package com.ncwu.iotdevice.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.ncwu.common.Constants.DeviceStatus;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.domain.vo.Result;
import com.ncwu.common.enums.ErrorCode;
import com.ncwu.common.enums.SuccessCode;
import com.ncwu.iotdevice.config.ServerConfig;
import com.ncwu.iotdevice.domain.Bo.WaterQualityDataBo;
import com.ncwu.iotdevice.domain.entity.VirtualDevice;
import com.ncwu.iotdevice.exception.DeviceRegisterException;
import com.ncwu.iotdevice.mapper.DeviceMapper;
import com.ncwu.iotdevice.service.DataSender;
import org.springframework.beans.factory.ObjectProvider;
import com.ncwu.iotdevice.service.VirtualWaterQualityDeviceService;
import jakarta.annotation.PostConstruct;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.Setter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.*;

import static com.ncwu.iotdevice.utils.Utils.keep3;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2025/12/29
 */
@Getter
@Slf4j
@Service
@RequiredArgsConstructor
public class VirtualWaterQualityDeviceServiceImpl extends ServiceImpl<DeviceMapper, VirtualDevice>
        implements VirtualWaterQualityDeviceService {

    private static final int WORKER_POOL_SIZE = 10;
    private static final int MIN_SCHEDULER_POOL_SIZE = 5;
    private static final int DEVICES_PER_SCHEDULER_THREAD = 100;
    private static final String FLAG_ENABLED = "1";
    private static final String FLAG_DISABLED = "0";
    private static final int SEASON_SPRING = 1;
    private static final int SEASON_SUMMER = 2;
    private static final int SEASON_AUTUMN = 3;
    private static final double CHLORINE_TURBIDITY_FACTOR = 0.2;
    private static final int MILLIS_PER_SECOND = 1000;

    private final Set<String> runningDevices = ConcurrentHashMap.newKeySet();

    final String deviceStatusPrefix = RedisKeyConstants.CACHE_DEVICE_STATUS_PREFIX;

    //存储设备上报时间戳，以便和心跳对齐
    private final ConcurrentHashMap<String, Long> reportTime = new ConcurrentHashMap<>();

    //工作线程池
    final ExecutorService pool = Executors.newFixedThreadPool(WORKER_POOL_SIZE);

    //设备是否已经完成了初始化
    @Setter
    public volatile boolean isInit = false;
    private ScheduledExecutorService scheduler;
    private final Map<String, ScheduledFuture<?>> deviceTasks = new ConcurrentHashMap<>();

    private final DeviceMapper deviceMapper;
    private final StringRedisTemplate redisTemplate;
    private final ServerConfig serverConfig;
    @Autowired
    private ObjectProvider<DataSender> dataSender;

    @PostConstruct
    void init() {
        Long size = redisTemplate.opsForSet().size(RedisKeyConstants.DEVICE_SENSOR);
        if (size == null) {
            throw new DeviceRegisterException("请先初始化设备");
        }
        scheduler = Executors.newScheduledThreadPool(
                Math.max(MIN_SCHEDULER_POOL_SIZE, (int) (this.count() / DEVICES_PER_SCHEDULER_THREAD)),
                Thread.ofVirtual().factory());
    }

    @Override
    public Result<String> startAll() {
        if (!isInit) {
            return Result.fail(ErrorCode.DEVICE_ERROR.code(), ErrorCode.DEVICE_INIT_ERROR.message());
        }
        Long size1 = redisTemplate.opsForSet().size(RedisKeyConstants.DEVICE_SENSOR);
        if (size1 == null) {
            return Result.fail(ErrorCode.UNKNOWN.code(), ErrorCode.UNKNOWN.message());
        }
        if (runningDevices.size() == size1) {
            //如果所有设备已经存在于运行设备集合中，无需继续
            return Result.fail(ErrorCode.DEVICE_DEVICE_RUNNING_NOW_ERROR.code(),
                    ErrorCode.DEVICE_DEVICE_RUNNING_NOW_ERROR.message());
        }
        Set<String> ids = redisTemplate.opsForSet().members(RedisKeyConstants.DEVICE_SENSOR);
        if (ids == null) {
            return Result.fail(ErrorCode.UNKNOWN.code(), ErrorCode.UNKNOWN.message());
        }
        List<String> list = ids.stream().toList();
        runningDevices.addAll(list);
        if (ids.isEmpty()) {
            return Result.fail(ErrorCode.DEVICE_ERROR.code(), ErrorCode.DEVICE_INIT_ERROR.message());
        }
        pool.submit(() -> {
            //修改数据库状态
            this.lambdaUpdate()
                    .in(VirtualDevice::getDeviceCode, ids)
                    .eq(VirtualDevice::getIsRunning, false)
                    .set(VirtualDevice::getStatus, DeviceStatus.ONLINE)
                    .set(VirtualDevice::getIsRunning, true).update();
        });
        //递归上报数据
        ids.forEach(this::scheduleNextReport);
        //递归上报心跳
        ids.forEach(this::startHeartbeat);
        log.info("成功开启{}台设备的数据流", ids.size());
        runningDevices.addAll(ids);
        //可以受检
        redisTemplate.opsForValue().set(RedisKeyConstants.SIM_WATER_QUALITY_CHECKED, FLAG_ENABLED);
        return Result.ok(SuccessCode.DEVICE_OPEN_SUCCESS.getCode(),
                SuccessCode.DEVICE_OPEN_SUCCESS.getMessage());
    }

    @Override
    public Result<String> startList(List<String> ids) {
        if (!isInit) {
            return Result.fail(ErrorCode.DEVICE_ERROR.code(), ErrorCode.DEVICE_INIT_ERROR.message());
        }
        runningDevices.addAll(ids);
        ids.forEach(this::scheduleNextReport);
        ids.forEach(this::startHeartbeat);
        //更新数据库状态,异步执行
        pool.submit(() -> {
            this.lambdaUpdate().in(VirtualDevice::getDeviceCode, ids)
                    .set(VirtualDevice::getStatus, DeviceStatus.ONLINE)
                    .set(VirtualDevice::getIsRunning, true);
        });
        //删除缓存
        redisTemplate.delete(deviceStatusPrefix);
        log.info("批量：成功开启{}台设备的数据流", ids.size());
        return Result.ok(SuccessCode.DEVICE_OPEN_SUCCESS.getCode(),
                SuccessCode.DEVICE_OPEN_SUCCESS.getMessage());
    }

    @Override
    public Result<String> stopAll() {
        //停止受检
        redisTemplate.opsForValue().set(RedisKeyConstants.SIM_WATER_QUALITY_CHECKED, FLAG_DISABLED);
        runningDevices.clear();
        //立即停止未进行的调度任务，正在运行的调度任务将再下一次上报时停止。
        deviceTasks.forEach((id, future) -> {
            if (future != null && !future.isCancelled()) {
                future.cancel(false);
            }
        });
        //更新数据库状态,异步执行
        pool.submit(() -> {
            this.lambdaUpdate()
                    .eq(VirtualDevice::getIsRunning, true)
                    .set(VirtualDevice::getIsRunning, false);
        });
        return Result.ok(SuccessCode.DEVICE_STOP_SUCCESS.getCode(), SuccessCode.DEVICE_STOP_SUCCESS.getMessage());
    }

    @Override
    public Result<String> offLine(List<String> ids) {
        log.info("下线设备：{}", sanitizeForLog(ids.toString()));
        pool.submit(() -> {
            lambdaUpdate()
                    .in(VirtualDevice::getDeviceCode, ids)
                    .set(VirtualDevice::getStatus, DeviceStatus.OFFLINE)
                    .set(VirtualDevice::getIsRunning, false)
                    .update();
        });
        ids.forEach(runningDevices::remove);
        return Result.ok(SuccessCode.DEVICE_OFFLINE_SUCCESS.getCode(), SuccessCode.DEVICE_OFFLINE_SUCCESS.getMessage());
    }

    /**
     * 对日志内容进行简单清洗，防止换行等导致日志注入
     */
    private String sanitizeForLog(String input) {
        if (input == null) {
            return null;
        }
        // 去除回车和换行，防止伪造多行日志
        return input.replace('\r', ' ')
                .replace('\n', ' ');
    }

    @Override
    public Result<String> stopList(List<String> ids) {
        if (ids == null || ids.isEmpty()) {
            return Result.fail(ErrorCode.UNKNOWN.code(), ErrorCode.UNKNOWN.message());
        }
        //移除运行中列表
        ids.forEach(runningDevices::remove);
        //停止未运行的任务
        ids.forEach(id -> {
            ScheduledFuture<?> future = deviceTasks.get(id);
            if (future != null) {
                future.cancel(false);
                deviceTasks.remove(id);
                runningDevices.remove(id);
            }
        });
        pool.submit(() -> {
            this.lambdaUpdate().in(VirtualDevice::getDeviceCode, ids)
                    .set(VirtualDevice::getIsRunning, false)
                    .update();
        });
        return Result.ok(SuccessCode.DEVICE_STOP_SUCCESS.getCode(), SuccessCode.DEVICE_STOP_SUCCESS.getMessage());
    }

    @Override
    public Result<String> destroyAll() {
        if (isRunning()) {
            return Result.fail(ErrorCode.DEVICE_DEVICE_RUNNING_NOW_ERROR.code(),
                    ErrorCode.DEVICE_DEVICE_RUNNING_NOW_ERROR.message());
        } else {
            this.isInit = false;
            return Result.ok(SuccessCode.DEVICE_REGISTER_SUCCESS.getCode(),
                    SuccessCode.DEVICE_REGISTER_SUCCESS.getMessage());
        }
    }

    private void scheduleNextReport(String deviceId) {
        if (!runningDevices.contains(deviceId)) {
            return;
        }
        //读取上报时间 - 使用水质传感器的配置
        String reportFrequency = serverConfig.getWaterQualityReportFrequency();
        String timeOffset = serverConfig.getWaterQualityReportTimeOffset();
        if (reportFrequency == null) {
            return;
        }
        long delay = Long.parseLong(reportFrequency) + ThreadLocalRandom.current()
                .nextLong(Long.parseLong(timeOffset));
        ScheduledFuture<?> future = scheduler.schedule(() -> {
            try {
                reportTime.put(deviceId, System.currentTimeMillis());
                processSingleDevice(deviceId);
                scheduleNextReport(deviceId);
            } catch (Exception e) {
                log.error("设备:{}上报失败,原因:{}", sanitizeForLog(deviceId), e.getMessage());
            }
        }, delay, TimeUnit.MILLISECONDS);
        deviceTasks.put(deviceId, future);
    }

    /**
     * 生成水质模拟器的数据
     *
     * @param deviceId 设备编号
     */
    private void processSingleDevice(String deviceId) {
        WaterQualityDataBo dataBo = new WaterQualityDataBo();
        dataBo.setTimeStamp(LocalDateTime.now());
        dataBo.setDevice(DeviceStatus.DEVICE_TYPE_WATER_QUALITY);
        dataBo.setDeviceId(deviceId);
        int season = Integer.parseInt(Objects.requireNonNull(redisTemplate.opsForValue().get(RedisKeyConstants.SIM_SEASON)));
        double ph, turbidity, chlorine;
        if (season == SEASON_SPRING) {
            ph = ThreadLocalRandom.current().nextDouble(6.8, 7.2);
            turbidity = ThreadLocalRandom.current().nextDouble(0.3, 0.6);
            chlorine = ThreadLocalRandom.current().nextDouble(0.3, 0.45);
        } else if (season == SEASON_SUMMER) {
            ph = ThreadLocalRandom.current().nextDouble(7.2, 7.8);
            turbidity = ThreadLocalRandom.current().nextDouble(0.4, 0.7);
            chlorine = ThreadLocalRandom.current().nextDouble(0.4, 0.7);
        } else if (season == SEASON_AUTUMN) {
            ph = ThreadLocalRandom.current().nextDouble(7.0, 7.5);
            turbidity = ThreadLocalRandom.current().nextDouble(0.2, 0.4);
            chlorine = ThreadLocalRandom.current().nextDouble(0.3, 0.45);
        } else {
            ph = ThreadLocalRandom.current().nextDouble(7.4, 8.0);
            turbidity = ThreadLocalRandom.current().nextDouble(0.1, 0.25);
            chlorine = ThreadLocalRandom.current().nextDouble(0.2, 0.35);
        }
        dataBo.setPh(keep3(ph));
        dataBo.setTurbidity(keep3(turbidity));
        dataBo.setChlorine(keep3(chlorine + turbidity * CHLORINE_TURBIDITY_FACTOR));
        dataBo.setStatus(DeviceStatus.NORMAL);
        sendData(dataBo);
    }

    /**
     * 发送模拟数据
     */
    private void sendData(WaterQualityDataBo dataBo) {
        dataSender.getObject().sendWaterQualityData(dataBo);
    }

    private boolean isRunning() {
        return !runningDevices.isEmpty();
    }

    /**
     * 单独开一个心跳任务
     */
    private void startHeartbeat(String deviceId) {
        int time = Integer.parseInt(serverConfig.getWaterQualityReportFrequency()) / MILLIS_PER_SECOND;
        int offset = Integer.parseInt(serverConfig.getWaterQualityReportTimeOffset()) / MILLIS_PER_SECOND;
        scheduler.scheduleAtFixedRate(() -> {
            long now = System.currentTimeMillis();
            Long lastReportTime = this.reportTime.get(deviceId);
            
            // 检查设备是否在线，如果不在运行则停止心跳
            if (!isDeviceOnline(deviceId)) {
                return;
            }
            
            // 使用当前时间作为心跳时间戳，确保心跳的时效性
            // 如果距离上次上报超过配置的时间间隔，说明设备可能有问题，但仍使用当前时间保持心跳
            long heartbeatTimestamp = now;
            try {
                dataSender.getObject().heartBeat(deviceId, heartbeatTimestamp);
            } catch (Exception e) {
                log.error("心跳发送异常: {}", e.getMessage(), e);
            }
        }, 0, time + offset, TimeUnit.SECONDS);
    }

    /**
     * 判断设备是否在线
     */
    private boolean isDeviceOnline(String deviceId) {
        //先查询缓存
        String s = redisTemplate.opsForValue().get(RedisKeyConstants.DEVICE_OFFLINE_PREFIX + deviceId);
        String status = DeviceStatus.ONLINE;
        if (s != null) {
            VirtualDevice device = this.lambdaQuery().eq(VirtualDevice::getDeviceCode, deviceId)
                    .one();
            if (device != null) {
                status = device.getStatus();
            }
        }
        return status.startsWith(DeviceStatus.ONLINE);
    }
}
