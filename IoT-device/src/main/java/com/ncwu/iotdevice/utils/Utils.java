package com.ncwu.iotdevice.utils;


import com.alibaba.nacos.shaded.com.google.common.util.concurrent.ThreadFactoryBuilder;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.ncwu.common.Constants.DeviceStatus;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.constant.RegexConstants;
import com.ncwu.common.enums.CampusEnum;
import com.ncwu.iotdevice.AOP.annotation.InitLuaScript;
import com.ncwu.iotdevice.config.ServerConfig;
import com.ncwu.iotdevice.domain.Bo.DeviceIdList;
import com.ncwu.iotdevice.domain.entity.VirtualDevice;
import com.ncwu.iotdevice.exception.DeviceRegisterException;
import com.ncwu.iotdevice.mapper.DeviceMapper;
import com.ncwu.iotdevice.service.VirtualMeterDeviceService;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.redisson.api.RBloomFilter;
import org.redisson.api.RedissonClient;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.ncwu.iotdevice.AOP.Aspects.InitLuaScript.Lua_script;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2025/12/21
 */
@Component
@RequiredArgsConstructor
public class Utils {
    private static final long DEVICE_BLOOM_EXPECTED_INSERTIONS = 100_000L;
    private static final double DEVICE_BLOOM_FALSE_PROBABILITY = 0.01;
    private static final String FLAG_ENABLED = "1";
    private static final String FLAG_DISABLED = "0";
    private static final String INITIAL_TIME = "0";
    private static final String DEFAULT_SEASON = "1";
    private static final String NOT_STARTED_HEARTBEAT = "-1";
    private static final int DECIMAL_SCALE = 3;
    private static final double PRESSURE_FLOW_FACTOR = 0.15;
    private static final double PRESSURE_NOISE_MIN = 0.01;
    private static final double PRESSURE_NOISE_MAX = 0.03;
    private static final int SCAN_BATCH_LARGE = 1000;
    private static final int SCAN_BATCH_MEDIUM = 10;
    private static final int SCAN_BATCH_SMALL = 3;
    private static final int ONLINE_SAMPLE_SIZE = 10;
    private static final int MARK_ONLINE_CORE_POOL = 5;
    private static final int MARK_ONLINE_MAX_POOL = 10;
    private static final int MARK_ONLINE_KEEP_ALIVE_SECONDS = 60;
    private static final int MARK_ONLINE_QUEUE_CAPACITY = 1000;

    private final StringRedisTemplate redisTemplate;


    /**
     * 此方法用于向 redis中初始化设备 id
     *
     * @param buildings     楼宇总数
     * @param floors        楼宇的层数
     * @param rooms         房间总数
     * @param redisTemplate redis 操作对象
     * @throws DeviceRegisterException 设备注册失败异常
     */
    public static DeviceIdList initAllRedisData(int buildings, int floors, int rooms,
                                                StringRedisTemplate redisTemplate, RedissonClient redissonClient) {

        if (buildings <= 0 || floors <= 0 || rooms <= 0) {
            throw new DeviceRegisterException("楼宇、楼层、房间数量必须大于 0");
        }
        Map<String, String> meterMap = new HashMap<>();
        List<String> meterDeviceIds = new ArrayList<>();
        List<String> waterQualityDeviceIds = new ArrayList<>();
        for (int i = CampusEnum.MIN_CODE; i <= CampusEnum.MAX_CODE; i++) {
            for (int b = 1; b <= buildings; b++) {
                for (int f = 1; f <= floors; f++) {
                    waterQualityDeviceIds.add(String.format("2%d%02d%02d001", i, b, f));
                    for (int r = 1; r <= rooms; r++) {
                        meterDeviceIds.add(String.format("1%d%02d%02d%03d", i, b, f, r));
                    }
                }
            }
        }
        // 先删除旧的布隆过滤器，避免残留数据影响
        RBloomFilter<String> bloomFilter = redissonClient.getBloomFilter(RedisKeyConstants.DEVICE_BLOOM);
        bloomFilter.delete();
        bloomFilter.tryInit(DEVICE_BLOOM_EXPECTED_INSERTIONS, DEVICE_BLOOM_FALSE_PROBABILITY);
        bloomFilter.add(meterDeviceIds);
        bloomFilter.add(waterQualityDeviceIds);
        Map<String, String> map = Stream.concat(meterDeviceIds.stream(), waterQualityDeviceIds.stream())
                .collect(Collectors.toMap(Function.identity(), id -> NOT_STARTED_HEARTBEAT));
        try {
            redisTemplate.opsForValue().set(RedisKeyConstants.SIM_TOTAL_BUILDINGS, String.valueOf(buildings));

            redisTemplate.opsForValue().set(RedisKeyConstants.SIM_FLOORS, String.valueOf(floors));

            redisTemplate.opsForValue().set(RedisKeyConstants.SIM_ROOMS, String.valueOf(rooms));
            //初始化标志位
            redisTemplate.opsForValue().set(RedisKeyConstants.SIM_IS_INIT, FLAG_ENABLED);
            //水表总用水量
            redisTemplate.opsForHash().putAll(RedisKeyConstants.METER_TOTAL_USAGE, meterMap);
            //水表设备 id 集合
            redisTemplate.opsForSet().add(RedisKeyConstants.DEVICE_METER, meterDeviceIds.toArray(new String[0]));
            //水质传感器设备 id 集合
            redisTemplate.opsForSet().add(RedisKeyConstants.DEVICE_SENSOR, waterQualityDeviceIds.toArray(new String[0]));
            //所以设备心跳表
            redisTemplate.opsForHash().putAll(RedisKeyConstants.ONLINE_MAP, map);
            //管网发生的特殊事件
            redisTemplate.opsForValue().set(RedisKeyConstants.SIM_MODE, DeviceStatus.MODE_NORMAL);
            //当天时间
            redisTemplate.opsForValue().set(RedisKeyConstants.SIM_TIME, INITIAL_TIME);
            //世界的季节
            redisTemplate.opsForValue().set(RedisKeyConstants.SIM_SEASON, DEFAULT_SEASON);
            //水表在线状态可否受检
            redisTemplate.opsForValue().set(RedisKeyConstants.SIM_METER_CHECKED, FLAG_DISABLED);
            //水质传感器在线状态可否受检
            redisTemplate.opsForValue().set(RedisKeyConstants.SIM_WATER_QUALITY_CHECKED, FLAG_DISABLED);
            redisTemplate.delete(RedisKeyConstants.SIM_SCHOOL_USAGE);
        } catch (Exception e) {
            throw new DeviceRegisterException("注册失败");
        }
        return new DeviceIdList(meterDeviceIds, waterQualityDeviceIds);
    }

    /**
     * 方法清除 redis 和数据库中对应的旧数据
     */
    public static void clearRedisAndDbData(StringRedisTemplate redisTemplate, DeviceMapper deviceMapper) {
        try {
            delRedisData(redisTemplate);
            redisScanDel(RedisKeyConstants.DEVICE_OFFLINE_PREFIX + "*", SCAN_BATCH_LARGE, redisTemplate);
            deviceMapper.delete(null);
        } catch (Exception e) {
            throw new DeviceRegisterException("移除设备失败");
        }
    }

    private static void delRedisData(StringRedisTemplate redisTemplate) {
        //清除缓存
        redisScanDel(RedisKeyConstants.SIM_SCHOOL_USAGE + ":*", SCAN_BATCH_SMALL, redisTemplate);
        redisScanDel(RedisKeyConstants.WATER_PREDICTION_USAGE_PREFIX + "*", SCAN_BATCH_SMALL, redisTemplate);
        redisScanDel("historical:*", SCAN_BATCH_LARGE, redisTemplate);
        redisScanDel(RedisKeyConstants.WATER_QUALITY_SCORE_PREFIX + "*", SCAN_BATCH_MEDIUM, redisTemplate);
        redisTemplate.opsForValue().set(RedisKeyConstants.SIM_IS_INIT, FLAG_DISABLED);
        redisTemplate.delete(RedisKeyConstants.SIM_ALL_DEVICE_NUMS);
        redisTemplate.delete(RedisKeyConstants.DEVICE_METER);
        redisTemplate.delete(RedisKeyConstants.DEVICE_SENSOR);
        redisTemplate.delete(RedisKeyConstants.METER_TOTAL_USAGE);
        redisTemplate.delete(RedisKeyConstants.ONLINE_MAP);
        redisTemplate.delete(RedisKeyConstants.SIM_TIME);
        redisTemplate.delete(RedisKeyConstants.SIM_SEASON);
        redisTemplate.delete(RedisKeyConstants.SIM_WATER_QUALITY_CHECKED);
        redisTemplate.delete(RedisKeyConstants.SIM_METER_CHECKED);
        redisTemplate.delete(RedisKeyConstants.DEVICE_DORMITORY_BUILDINGS);
        redisTemplate.delete(RedisKeyConstants.DEVICE_EDUCATION_BUILDINGS);
        redisTemplate.delete(RedisKeyConstants.DEVICE_EXPERIMENT_BUILDINGS);
        redisTemplate.delete(RedisKeyConstants.DEVICE_BLOOM_CONFIG);
        redisTemplate.delete(RedisKeyConstants.EMAIL_BLOOM_CONFIG);
        redisTemplate.delete(RedisKeyConstants.PHONE_BLOOM_CONFIG);
        redisTemplate.delete(RedisKeyConstants.UID_BLOOM_CONFIG);
        redisTemplate.delete(RedisKeyConstants.DEVICE_BLOOM);
        redisTemplate.delete(RedisKeyConstants.PHONE_BLOOM_FILTER);
        redisTemplate.delete(RedisKeyConstants.UID_BLOOM_FILTER);
        redisTemplate.delete(RedisKeyConstants.SIM_IS_INIT);
        redisTemplate.delete(RedisKeyConstants.SIM_MODE);
    }

    /**
     * 方法按照字符串匹配规则删除 redis的 key
     *
     * @param pattern 匹配规则
     * @param count   扫描数量
     */
    public static void redisScanDel(String pattern, int count, StringRedisTemplate redisTemplate) {
        ScanOptions options = ScanOptions.scanOptions()
                .match(pattern)
                .count(count)
                .build();
        try (Cursor<byte[]> cursor = redisTemplate.executeWithStickyConnection(
                connection -> connection.keyCommands().scan(options)
        )) {
            Set<String> keys = new HashSet<>();
            while (cursor.hasNext()) {
                keys.add(new String(cursor.next()));
                // 扫到一批就删一批，避免 key 堆积
                if (keys.size() >= count) {
                    redisTemplate.delete(keys);
                    keys.clear();
                }
            }
            // 删掉最后不足一批的
            if (!keys.isEmpty()) {
                redisTemplate.delete(keys);
            }
        }
    }

    public static double keep3(double v) {
        return BigDecimal.valueOf(v)
                .setScale(DECIMAL_SCALE, RoundingMode.HALF_UP)
                .doubleValue();
    }

    /**
     * 根据管网水流对水压进行计算和离散化
     */
    public static double waterPressureGenerate(double flow, ServerConfig serverConfig) {
        //管网初始压力
        double p0 = serverConfig.getP0();
        double pressure = p0 - PRESSURE_FLOW_FACTOR * flow
                + ThreadLocalRandom.current().nextDouble(PRESSURE_NOISE_MIN, PRESSURE_NOISE_MAX);
        //离散步长
        double s = serverConfig.getStep();
        double Pdiscrete = Math.round(pressure / s) * s;
        //管网最小压力
        double Pmin = serverConfig.getPmin();
        //管网最大压力
        double Pmax = serverConfig.getPmax();
        return keep3(Math.min(Math.max(Pdiscrete, Pmin), Pmax));
    }

    /**
     * 设备上线后置处理器
     */
    public void markDeviceOnline(String deviceCode, long timestamp, DeviceMapper deviceMapper,
                                 StringRedisTemplate redisTemplate) {
        //得到自定义线程池
        ExecutorService pools = getExecutorPools("markDeviceOnline",
                MARK_ONLINE_CORE_POOL, MARK_ONLINE_MAX_POOL, MARK_ONLINE_KEEP_ALIVE_SECONDS, MARK_ONLINE_QUEUE_CAPACITY);
        // 1. 更新数据库状态（仅当当前为 offline 时）
        pools.submit(() -> {
            LambdaUpdateWrapper<VirtualDevice> updateWrapper =
                    new LambdaUpdateWrapper<VirtualDevice>()
                            .eq(VirtualDevice::getDeviceCode, deviceCode)
                            .eq(VirtualDevice::getStatus, DeviceStatus.OFFLINE)
                            .set(VirtualDevice::getIsRunning, true)
                            .set(VirtualDevice::getStatus, DeviceStatus.ONLINE);
            deviceMapper.update(updateWrapper);
        });

        // 2. 清理离线缓存
        redisTemplate.delete(RedisKeyConstants.DEVICE_OFFLINE_PREFIX + deviceCode);
        redisTemplate.delete(RedisKeyConstants.CACHE_DEVICE_STATUS_PREFIX + deviceCode);

        // 3. 加入心跳监控
        redisTemplate.opsForHash()
                .put(RedisKeyConstants.ONLINE_MAP, deviceCode, String.valueOf(timestamp));
    }


    @InitLuaScript("CheckIds.lua")
    public boolean checkId(List<String> ids) {
        Long result = redisTemplate.execute(
                Lua_script,
                List.of(RedisKeyConstants.DEVICE_METER),
                ids.toArray()
        );
        return Long.valueOf(1L).equals(result);
    }

    /**
     * 得到一个自定义线程池
     *
     * @param name        线程池名称
     * @param coreSize    核心线程池数量
     * @param maxSize     最大线程数量
     * @param seconds     线程空闲生存时间
     * @param tasksLength 最多任务数量
     * @return pool 自定义线程池
     */
    public static ExecutorService getExecutorPools(String name, int coreSize, int maxSize, int seconds, int tasksLength) {
        ThreadFactory namedThreadFactory = new ThreadFactoryBuilder()
                .setNameFormat(name).build();
        return new ThreadPoolExecutor(
                coreSize,                      // 核心线程
                maxSize,                     // 最大线程
                seconds, TimeUnit.SECONDS,  // 空闲生存时间
                new ArrayBlockingQueue<>(tasksLength), // 有界队列
                namedThreadFactory,     // 自定义名称方便排查
                new ThreadPoolExecutor.CallerRunsPolicy() // 拒绝策略：队列满了让调用者自己执行
        );
    }

    /**
     * 方法给出检测设备上下线的一个合理时间戳
     */
    public long getNow() {
        long now = 0;
        Map<Object, Object> entries = redisTemplate.opsForHash().randomEntries(RedisKeyConstants.ONLINE_MAP, ONLINE_SAMPLE_SIZE);
        if (entries != null && !entries.isEmpty()) {
            if (entries.size() == 1) {
                return System.currentTimeMillis();
            }
            long sum = 0;
            for (Object value : entries.values()) {
                sum += Long.parseLong(value.toString());
            }
            now = sum / entries.size();  // 用实际数量除
        }
        return now;
    }

    /**
     * 检查设备列表中是否有无效设备（不在Redis中的设备）
     *
     * @param deviceIds 设备ID列表
     * @return true如果有无效设备，false如果所有设备都有效
     */
    public boolean hasInvalidDevice(String key, List<String> deviceIds) {
        AtomicBoolean hasInvalidDevice = new AtomicBoolean(false);
        deviceIds.forEach(id -> {
            Boolean isMember = redisTemplate.opsForSet().isMember(RedisKeyConstants.DEVICE_PREFIX + key, id);
            if (Boolean.FALSE.equals(isMember)) {
                hasInvalidDevice.set(true);
            }
        });
        return hasInvalidDevice.get();
    }

    public boolean hasInvalidDevice(List<@NotBlank(message = "设备ID不能为空") @Pattern(
            regexp = RegexConstants.DEVICE_ID_REGEX,
            message = "设备ID格式错误"
    ) String> deviceIds) {
        AtomicBoolean hasInvalidDevice = new AtomicBoolean(false);
        deviceIds.forEach(id -> {
            // 根据设备ID第一位判断类型：1=水表，2=传感器
            String deviceType = id.startsWith(DeviceStatus.DEVICE_PREFIX_METER)
                    ? DeviceStatus.DEVICE_KIND_METER : DeviceStatus.DEVICE_KIND_SENSOR;
            Boolean isMember = redisTemplate.opsForSet().isMember(RedisKeyConstants.DEVICE_PREFIX + deviceType, id);
            if (Boolean.FALSE.equals(isMember)) {
                hasInvalidDevice.set(true);
            }
        });
        return hasInvalidDevice.get();
    }
}


