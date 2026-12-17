package com.ncwu.iotservice.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.common.util.concurrent.AtomicDouble;
import com.ncwu.common.apis.iot_device.VirtualMeterDeviceService;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.influxdb.client.InfluxDBClient;
import com.influxdb.client.QueryApi;
import com.influxdb.query.FluxRecord;
import com.influxdb.query.FluxTable;
import com.ncwu.common.Constants.DeviceStatus;
import com.ncwu.common.apis.iot_service.IotDataService;
import com.ncwu.common.constant.HeaderConstants;
import com.ncwu.common.constant.InfluxConstants;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.constant.WaterThresholdConstants;
import com.ncwu.common.enums.CampusEnum;
import com.ncwu.common.enums.ErrorCode;
import com.ncwu.common.enums.SuccessCode;
import com.ncwu.common.domain.vo.Result;
import com.ncwu.iotservice.config.ServiceConfig;
import com.ncwu.iotservice.entity.BO.SchoolUsageBO;
import com.ncwu.common.domain.bo.ToAIBO;
import com.ncwu.iotservice.entity.IotDeviceData;
import com.ncwu.iotservice.entity.VO.UsageBO;
import com.ncwu.iotservice.entity.WaterUsageRecord;
import com.ncwu.iotservice.exception.QueryFailedException;
import com.ncwu.iotservice.mapper.IoTDeviceDataMapper;
import com.ncwu.iotservice.mapper.WaterUsageRecordMapper;
import com.ncwu.iotservice.service.IoTDataService;
import com.ncwu.iotservice.util.ExcelExportUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.dubbo.config.annotation.DubboReference;
import org.apache.dubbo.config.annotation.DubboService;
import org.jspecify.annotations.NonNull;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.*;

import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static com.ncwu.common.utils.Utils.keep2;
import static com.ncwu.iotservice.util.DataFormatUtils.getDateFormatBo;

/**
 * 查询、计算Iot设备数据
 *
 * @author jingxu
 * @version 1.0.0
 * @since 2025/12/20
 */
@Slf4j
@Service
@RequiredArgsConstructor
@DubboService(version = "1.0.0", interfaceClass = IotDataService.class)
public class IoTDataServiceImpl extends ServiceImpl<IoTDeviceDataMapper, IotDeviceData> implements IoTDataService, IotDataService {

    private static final int WORKER_POOL_SIZE = 100;
    private static final long REALTIME_METRIC_TTL_SECONDS = 5L;
    private static final long HISTORICAL_CUTOFF_HOURS = 23L;
    private static final long LOGICAL_EXPIRE_SECONDS = 120L;
    private static final long TRENDS_CACHE_TTL_SECONDS = 60L;
    private static final long QUALITY_SCORE_BASE_TTL_SECONDS = 60L;
    private static final int QUALITY_SCORE_JITTER_SECONDS = 10;
    private static final long PYTHON_TIMEOUT_SECONDS = 15L;
    private static final String ENV_PYTHON_EXECUTABLE = "PYTHON_EXECUTABLE";
    private static final String DEFAULT_PYTHON_EXECUTABLE = "python3";
    private static final String WATER_QUALITY_SCRIPT = "water_quality.py";
    private static final double PERCENT_SCALE = 100.0;
    private static final int REGION_EDUCATION = 1;
    private static final int REGION_EXPERIMENT = 2;
    private static final int PEAK_SLOTS_MAX_INDEX = 95;
    private static final long PEAK_START_STEP_MINUTES = 15L;
    private static final long PEAK_END_STEP_MINUTES = 30L;
    private static final int TOP_PEAK_COUNT = 3;
    private static final long RECENT_WEEK_DAYS = 7L;
    private static final int SWING_SAMPLE_COUNT = 15;
    private static final long SWING_SAMPLE_SECONDS = 40L;
    private static final int NIGHT_WINDOW_STEP_MINUTES = 10;
    private static final int NIGHT_TOTAL_MINUTES = 8 * 60;
    private static final int EXPORT_MAX_SAFE_SIZE = 10_000;
    private static final long HISTORICAL_LOCK_WAIT_SECONDS = 5L;
    private static final long HISTORICAL_CACHE_TTL_HOURS = 2L;

    private final InfluxDBClient influxDBClient;
    private final StringRedisTemplate redisTemplate;
    private final IoTDeviceDataMapper ioTDeviceDataMapper;
    private final RedissonClient redissonClient;
    private final ObjectMapper objectMapper;
    private final ServiceConfig serviceConfig;

    private final WaterUsageRecordMapper waterUsageRecordMapper;
    private final ExecutorService pool = Executors.newFixedThreadPool(WORKER_POOL_SIZE);

    @DubboReference(version = "1.0.0")
    private VirtualMeterDeviceService virtualMeterDeviceService;

    @Override
    public Result<Double> getRangeUsage(LocalDateTime start, LocalDateTime end, String deviceId) {
        DateFormatBo result = getDateFormatBo(start, end);
        // Flux 查询一次拿到 start 和 end 的累计值
        String fluxQuery = String.format("""
                from(bucket:"%s")
                  |> range(start: %s, stop: %s)
                  |> filter(fn: (r) => r._measurement == "%s" and r._field == "%s" and r.%s == "%s")
                  |> keep(columns: ["_time", "_value"])
                  |> sort(columns:["_time"])
                """, InfluxConstants.DEFAULT_BUCKET, result.startTime(), result.endTime(),
                InfluxConstants.MEASUREMENT_WATER_METER, InfluxConstants.FIELD_USAGE,
                InfluxConstants.TAG_DEVICE_ID, deviceId);

        QueryApi queryApi = influxDBClient.getQueryApi();

        List<Double> values;
        try {
            values = queryApi.query(fluxQuery).stream()
                    .flatMap(t -> t.getRecords().stream())
                    .map(r -> r.getValue() != null ? ((Number) r.getValue()).doubleValue() : 0)
                    .toList();
        } catch (Exception e) {
            throw new QueryFailedException(null);
        }

        if (values.isEmpty()) {
            return Result.ok(SuccessCode.DATA_EMPTY.getCode(), SuccessCode.DATA_EMPTY.getMessage());
        }

        double startValue = values.getFirst(); // 第一条 = start 时间点累计量
        double endValue = values.getLast(); // 最后一条 = end 时间点累计量
        double usage = endValue - startValue;
        return Result.ok(keep2(usage));
    }



    public record DateFormatBo(String startTime, String endTime) {
    }

    @Override
    public Result<Double> getTotalUsage(String deviceId) {
        Double value = Double.valueOf(Objects.requireNonNull(redisTemplate.opsForHash()
                .get(RedisKeyConstants.METER_TOTAL_USAGE, deviceId)).toString());
        return Result.ok(value);
    }

    @Override
    public Result<Map<String, Double>> getSumWaterUsage(List<String> ids) {
        List<Object> values = redisTemplate.opsForHash().multiGet(RedisKeyConstants.METER_TOTAL_USAGE, new ArrayList<>(ids));
        Map<String, Double> collect = IntStream.range(0, ids.size()).boxed()
                .collect(Collectors.toMap(ids::get, i -> Double.valueOf(values.get(i).toString())));
        return Result.ok(collect);
    }

    @Override
    public Result<Double> getFlowNow(String deviceId) {
        String cacheKey = RedisKeyConstants.FLOW_NOW_PREFIX + deviceId;
        String cached = redisTemplate.opsForValue().get(cacheKey);
        if (cached != null) {
            return Result.ok(Double.parseDouble(cached));
        }
        String fluxQuery = String.format("""
                from(bucket: "%s")
                |> range(start: -10s)
                |> filter(fn: (r) =>
                        r._measurement == "%s" and
                        r._field == "%s" and
                        r.%s == "%s"
                   )
                |> last()
                |> keep(columns: ["_time", "_value"])
                """, InfluxConstants.DEFAULT_BUCKET, InfluxConstants.MEASUREMENT_WATER_METER,
                InfluxConstants.FIELD_FLOW, InfluxConstants.TAG_DEVICE_ID, deviceId);
        Double flow;
        try {
            flow = influxDBClient.getQueryApi().query(fluxQuery).stream()
                    .flatMap(t -> t.getRecords().stream())
                    .map(r -> r.getValue() != null ? ((Number) r.getValue()).doubleValue() : 0)
                    .findFirst()
                    .orElse(0.0);
        } catch (Exception e) {
            throw new QueryFailedException("查询失败，请重试");
        }
        redisTemplate.opsForValue().set(cacheKey, String.valueOf(flow), REALTIME_METRIC_TTL_SECONDS, TimeUnit.SECONDS);
        return Result.ok(flow);
    }

    /**
     * 此方法的调用是昂贵的。必要时，需要分布式锁+逻辑过期
     */
    @Override
    public Result<Double> getSchoolUsage(int school, LocalDateTime start, LocalDateTime end) {
        //时间戳转换
        DateFormatBo dateFormatBo = getDateFormatBo(start, end);
        String startTime = dateFormatBo.startTime();
        String endTime = dateFormatBo.endTime();

        //检查时间跨度：超过23小时视为历史数据查询，使用分级缓存策略
        if (Duration.between(start, end).toHours() >= HISTORICAL_CUTOFF_HOURS) {
            return getHistoricalSchoolUsageWithCache(school, startTime, endTime);
        }

        String cacheKey = buildRealtimeSchoolUsageCacheKey(school, startTime, endTime);
        RLock lock = redissonClient.getLock(RedisKeyConstants.SCHOOL_USAGE_UPDATE_LOCK_PREFIX + cacheKey);
        Double res = null;
        String json = redisTemplate.opsForValue().get(cacheKey);
        if (json == null) {
            try {
                if (lock.tryLock()) {
                    Result<Double> usage = getSchoolUsageFromDb(school, startTime, endTime);
                    res = usage.getData();
                    setValueToCache(res, cacheKey);
                }
            } catch (Exception e) {
                throw new RuntimeException(e);
            } finally {
                if (lock.isHeldByCurrentThread()) {
                    lock.unlock();
                }
            }
        } else {
            SchoolUsageBO usageBO;
            try {
                usageBO = objectMapper.readValue(json, SchoolUsageBO.class);
            } catch (JsonProcessingException e) {
                throw new RuntimeException(e);
            }
            if (usageBO.getExpireTime().isBefore(LocalDateTime.now())) {
                res = usageBO.getUsage();
                pool.submit(() -> {
                    try {
                        if (lock.tryLock()) {
                            Result<Double> usage = getSchoolUsageFromDb(school, startTime, endTime);
                            setValueToCache(usage.getData(), cacheKey);
                        }
                    } catch (Exception e) {
                        throw new RuntimeException(e);
                    } finally {
                        if (lock.isHeldByCurrentThread()) {
                            lock.unlock();
                        }
                    }
                });
            } else {
                res = usageBO.getUsage();
            }
        }
        if (res == null || !Double.isFinite(res) || res < 0) {
            return getSchoolUsageFromDb(school, startTime, endTime);
        }
        return Result.ok(res);
    }

    @Async
    public void setValueToCache(Double data, String cacheKey) {
        LocalDateTime expireTime = LocalDateTime.now().plusSeconds(LOGICAL_EXPIRE_SECONDS);
        SchoolUsageBO usageBO = new SchoolUsageBO(
                data != null && Double.isFinite(data) && data >= 0 ? data : 0.0,
                expireTime);
        try {
            //序列化
            String json = objectMapper.writeValueAsString(usageBO);
            redisTemplate.opsForValue().set(cacheKey, json);
        } catch (JsonProcessingException e) {
            throw new RuntimeException(e);
        }
    }

    public Result<Double> getSchoolUsageFromDb(int school, String startTime, String endTime) {
        String fluxQuery = String.format("""
                import "strings"
                
                from(bucket: "%s")
                  |> range(start: %s, stop: %s)
                  |> filter(fn: (r) =>
                      r._measurement == "%s" and
                      r._field == "%s"
                  )
                  |> group(columns: ["%s"])
                  |> sort(columns: ["_time"])
                  |> reduce(
                      identity: {first: 0.0, last: 0.0, isFirst: true},
                      fn: (r, accumulator) => ({
                          first: if accumulator.isFirst then r._value else accumulator.first,
                          last: r._value,
                          isFirst: false
                      })
                  )
                  |> map(fn: (r) => ({
                      deviceId: r.deviceId,
                      usage: r.last - r.first
                  }))
                  |> filter(fn: (r) =>
                      strings.substring(v: r.deviceId, start: 1, end: 2) == "%s"
                  )
                  |> group()
                  |> sum(column: "usage")
                  |> map(fn: (r) => ({ _value: r.usage }))
                """, InfluxConstants.DEFAULT_BUCKET, startTime, endTime,
                InfluxConstants.MEASUREMENT_WATER_METER, InfluxConstants.FIELD_USAGE,
                InfluxConstants.TAG_DEVICE_ID, school);

        Double usage;
        List<FluxTable> tables = influxDBClient.getQueryApi().query(fluxQuery);
        if (tables.isEmpty()) {
            return Result.ok(0.0);
        }
        usage = tables.stream()
                .flatMap(table -> table.getRecords().stream())
                .map(record -> (record.getValue() != null ? ((Number) record.getValue()).doubleValue() : null))
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(0.0);
        // 负数说明数据异常，按0降级
        if (usage != null && usage < 0) {
            return Result.ok(0.0);
        }
        return Result.ok(usage);
    }

    @Override
    public Result<List<UsageBO>> waterTrendsForTheWeek(int campus) {
        String cacheKey = RedisKeyConstants.WATER_TRENDS_PREFIX + campus;
        String cached = redisTemplate.opsForValue().get(cacheKey);
        if (cached != null) {
            try {
                List<UsageBO> usageBOS = objectMapper.readValue(cached,
                        objectMapper.getTypeFactory().constructCollectionType(List.class, UsageBO.class));
                return Result.ok(usageBOS);
            } catch (JsonProcessingException e) {
                log.warn("解析缓存趋势数据失败", e);
            }
        }
        List<UsageBO> usageBOS = waterUsageRecordMapper.waterTrendsForTheWeek(campus);
        try {
            redisTemplate.opsForValue().set(cacheKey, objectMapper.writeValueAsString(usageBOS),
                    TRENDS_CACHE_TTL_SECONDS, TimeUnit.SECONDS);
        } catch (JsonProcessingException e) {
            log.warn("序列化趋势数据失败", e);
        }
        return Result.ok(usageBOS);
    }

    @Override
    public Result<Double> getAnnulus(String deviceId) {
        LocalDateTime todayAtThisTime = LocalDateTime.now();
        LocalDateTime yestDayZeroTime = LocalDate.now().minusDays(1).atStartOfDay();
        LocalDateTime yestDayAtThisTime = todayAtThisTime.minusDays(1);
        LocalDateTime todayZeroTime = yestDayZeroTime.plusDays(1);


        Result<Double> yestDayUsage = getRangeUsage(yestDayZeroTime, yestDayAtThisTime, deviceId);
        Result<Double> todayUsage = getRangeUsage(todayZeroTime, todayAtThisTime, deviceId);

        //检查是否失败
        if (Objects.equals(yestDayUsage.getCode(), ErrorCode.QUERY_FAILED_ERROR.code()) ||
                Objects.equals(todayUsage.getCode(), ErrorCode.QUERY_FAILED_ERROR.code())) {
            return Result.fail(ErrorCode.QUERY_FAILED_ERROR.code(), ErrorCode.QUERY_FAILED_ERROR.message());
        }

        //检查是否有有效数据
        if (Objects.equals(yestDayUsage.getCode(), SuccessCode.DATA_EMPTY.getCode()) ||
                Objects.equals(todayUsage.getCode(), SuccessCode.DATA_EMPTY.getCode()) || yestDayUsage.getData() <= 0) {

            return Result.ok(Double.NaN, SuccessCode.DATA_EMPTY.getCode(), SuccessCode.DATA_EMPTY.getMessage());
        }
        //计算环比
        double annulus = (todayUsage.getData() - yestDayUsage.getData()) / yestDayUsage.getData();
        return Result.ok(annulus);
    }

    @Override
    public Result<Double> getOfflineRate() {
        double offLineRate = ioTDeviceDataMapper.getOffLineRate();
        return Result.ok(offLineRate);
    }

    @Override
    public Result<Double> getWaterQualityScore(String deviceId) {
        String score = redisTemplate.opsForValue().get(RedisKeyConstants.WATER_QUALITY_SCORE_PREFIX + deviceId);
        if (score != null) {
            return Result.ok(Double.parseDouble(score));
        } else {
            Result<Double> turbidity = getTurbidity(deviceId);
            Result<Double> ph = getPh(deviceId);
            Result<Double> chlorine = getChlorine(deviceId);
            Double chlorineData = chlorine.getData();
            Double phData = ph.getData();
            Double turbidityData = turbidity.getData();
            if (chlorineData == null || phData == null || turbidityData == null) {
                return Result.fail(Double.NaN, ErrorCode.QUERY_FAILED_ERROR.code(), ErrorCode.QUERY_FAILED_ERROR.message());
            } else if (chlorineData.isNaN() || phData.isNaN() || turbidityData.isNaN()) {
                return Result.ok(Double.NaN);
            } else {
                if (turbidityData > WaterThresholdConstants.TURBIDITY_MAX
                        || (phData < WaterThresholdConstants.PH_MIN || phData > WaterThresholdConstants.PH_MAX)
                        || (chlorineData < WaterThresholdConstants.CHLORINE_MIN || chlorineData > WaterThresholdConstants.CHLORINE_MAX)) {
                    //不合格
                    return Result.ok(0.0);
                } else {
                    String pythonExecutable = System.getenv().getOrDefault(ENV_PYTHON_EXECUTABLE, DEFAULT_PYTHON_EXECUTABLE);
                    Path pythonScriptPath = null;
                    try {
                        // Spring Boot fat jar 中的 classpath 资源不是普通文件，先释放到临时文件再交给 Python。
                        try (InputStream script = getClass().getClassLoader().getResourceAsStream(WATER_QUALITY_SCRIPT)) {
                            if (script == null) {
                                throw new IOException(WATER_QUALITY_SCRIPT + " not found on classpath");
                            }
                            pythonScriptPath = Files.createTempFile("water-quality-", ".py");
                            Files.copy(script, pythonScriptPath, StandardCopyOption.REPLACE_EXISTING);
                        }

                        String[] cmd = {
                                pythonExecutable,
                                pythonScriptPath.toString(),
                                String.valueOf(turbidityData),
                                String.valueOf(phData),
                                String.valueOf(chlorineData)
                        };
                        ProcessBuilder processBuilder = new ProcessBuilder(cmd)
                                .redirectErrorStream(true);
                        Process pr = processBuilder.start();
                        String resultStr;
                        try (BufferedReader reader = new BufferedReader(new InputStreamReader(pr.getInputStream()))) {
                            resultStr = reader.lines().collect(Collectors.joining("\n")).trim();
                        }
                        if (!pr.waitFor(PYTHON_TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
                            pr.destroyForcibly();
                            log.error("Python 水质评分执行超时: {}", String.join(" ", cmd));
                            return Result.fail(Double.NaN, ErrorCode.QUERY_FAILED_ERROR.code(),
                                    "Python water quality calculation timed out");
                        }
                        if (pr.exitValue() != 0) {
                            log.error("Python 水质评分执行失败，exitCode={}, output={}", pr.exitValue(), resultStr);
                            return Result.fail(Double.NaN, ErrorCode.QUERY_FAILED_ERROR.code(),
                                    "Python water quality calculation failed");
                        }
                        try {
                            double result = keep2(Double.parseDouble(resultStr)) * PERCENT_SCALE;
                            redisTemplate.opsForValue().set(RedisKeyConstants.WATER_QUALITY_SCORE_PREFIX + deviceId,
                                    String.valueOf(result),
                                    QUALITY_SCORE_BASE_TTL_SECONDS + ThreadLocalRandom.current().nextInt(QUALITY_SCORE_JITTER_SECONDS),
                                    TimeUnit.SECONDS);
                            return Result.ok(result);
                        } catch (NumberFormatException e) {
                            log.error("无法解析Python输出为数字: {}", resultStr);
                            return Result.fail(Double.NaN, ErrorCode.QUERY_FAILED_ERROR.code(),
                                    "Cannot parse Python output: " + resultStr);
                        }
                    } catch (IOException | InterruptedException e) {
                        if (e instanceof InterruptedException) {
                            Thread.currentThread().interrupt();
                        }
                        log.error("Python 水质评分调用失败，executable={}", pythonExecutable, e);
                        return Result.fail(Double.NaN, ErrorCode.QUERY_FAILED_ERROR.code(), ErrorCode.QUERY_FAILED_ERROR.message());
                    } finally {
                        if (pythonScriptPath != null) {
                            try {
                                Files.deleteIfExists(pythonScriptPath);
                            } catch (IOException e) {
                                log.warn("删除临时 Python 脚本失败: {}", pythonScriptPath, e);
                            }
                        }
                    }
                }
            }
        }

    }

    @Override
    public Result<Double> getTurbidity(String deviceId) {
        String cacheKey = RedisKeyConstants.WATER_TURBIDITY_PREFIX + deviceId;
        String cached = redisTemplate.opsForValue().get(cacheKey);
        if (cached != null) {
            return Result.ok(Double.parseDouble(cached));
        }
        String flux = String.format("""
                    from(bucket: "%s")
                      |> range(start: -1m)
                      |> filter(fn: (r) =>
                        r._measurement == "%s" and
                        r._field == "%s" and
                        r.%s == "%s"
                      )
                      |> last()
                      |> keep(columns: ["_time", "_value"])
                """, InfluxConstants.DEFAULT_BUCKET, InfluxConstants.MEASUREMENT_WATER_QUALITY,
                InfluxConstants.FIELD_TURBIDITY, InfluxConstants.TAG_DEVICE_ID, deviceId);
        Result<Double> result = getQueryResult(flux);
        if (result.getData() != null && !result.getData().isNaN()) {
            redisTemplate.opsForValue().set(cacheKey, String.valueOf(result.getData()), REALTIME_METRIC_TTL_SECONDS, TimeUnit.SECONDS);
        }
        return result;
    }

    @NonNull
    private Result<Double> getQueryResult(String flux) {
        Double v;
        try {
            List<FluxTable> query = influxDBClient.getQueryApi().query(flux);
            v = query.stream().flatMap(t -> t.getRecords().stream())
                    .map(r -> r.getValue() != null ? ((Number) r.getValue()).doubleValue() : Double.NaN)
                    .findFirst()
                    .orElse(Double.NaN);
        } catch (Exception e) {
            throw new QueryFailedException("influxDB 查询失败");
        }
        return Result.ok(v);
    }

    @Override
    public Result<Double> getPh(String deviceId) {
        String cacheKey = RedisKeyConstants.WATER_PH_PREFIX + deviceId;
        String cached = redisTemplate.opsForValue().get(cacheKey);
        if (cached != null) {
            return Result.ok(Double.parseDouble(cached));
        }
        String flux = String.format("""
                    from(bucket: "%s")
                      |> range(start: -1m)
                      |> filter(fn: (r) =>
                        r._measurement == "%s" and
                        r._field == "%s" and
                        r.%s == "%s"
                      )
                      |> last()
                      |> keep(columns: ["_time", "_value"])
                """, InfluxConstants.DEFAULT_BUCKET, InfluxConstants.MEASUREMENT_WATER_QUALITY,
                InfluxConstants.FIELD_PH, InfluxConstants.TAG_DEVICE_ID, deviceId);
        Result<Double> result = getQueryResult(flux);
        if (result.getData() != null && !result.getData().isNaN()) {
            redisTemplate.opsForValue().set(cacheKey, String.valueOf(result.getData()), REALTIME_METRIC_TTL_SECONDS, TimeUnit.SECONDS);
        }
        return result;
    }

    @Override
    public Result<Double> getChlorine(String deviceId) {
        String cacheKey = RedisKeyConstants.WATER_CHLORINE_PREFIX + deviceId;
        String cached = redisTemplate.opsForValue().get(cacheKey);
        if (cached != null) {
            return Result.ok(Double.parseDouble(cached));
        }
        String flux = String.format("""
                    from(bucket: "%s")
                      |> range(start: -1m)
                      |> filter(fn: (r) =>
                        r._measurement == "%s" and
                        r._field == "%s" and
                        r.%s == "%s"
                      )
                      |> last()
                      |> keep(columns: ["_time", "_value"])
                """, InfluxConstants.DEFAULT_BUCKET, InfluxConstants.MEASUREMENT_WATER_QUALITY,
                InfluxConstants.FIELD_CHLORINE, InfluxConstants.TAG_DEVICE_ID, deviceId);
        Result<Double> result = getQueryResult(flux);
        if (result.getData() != null && !result.getData().isNaN()) {
            redisTemplate.opsForValue().set(cacheKey, String.valueOf(result.getData()), REALTIME_METRIC_TTL_SECONDS, TimeUnit.SECONDS);
        }
        return result;
    }

    @Override
    public Result<Map<LocalDateTime, Double>> getFlowTendency(
            LocalDateTime start,
            LocalDateTime end,
            String deviceId) {

        DateFormatBo dateFormatBo = getDateFormatBo(start, end);
        String startTime = dateFormatBo.startTime();
        String endTime = dateFormatBo.endTime();
        String flux = String.format("""
                from(bucket: "%s")
                  |> range(start: %s, stop: %s)
                  |> filter(fn: (r) =>
                    r._measurement == "%s" and
                    r._field == "%s" and
                    r.%s == "%s"
                  )
                  |> keep(columns: ["_time", "_value"])
                """, InfluxConstants.DEFAULT_BUCKET, startTime, endTime,
                InfluxConstants.MEASUREMENT_WATER_QUALITY, InfluxConstants.FIELD_FLOW,
                InfluxConstants.TAG_DEVICE_ID, deviceId);

        List<FluxTable> tables = influxDBClient.getQueryApi().query(flux);

        // ① 先把 Stream 变成 List，避免二次消费
        List<FluxRecord> records = tables.stream()
                .flatMap(t -> t.getRecords().stream())
                .toList();

        // ② 组装时间 -> 值
        Map<LocalDateTime, Double> resultMap = records.stream()
                .collect(Collectors.toMap(
                        r -> LocalDateTime.ofInstant(
                                Objects.requireNonNull(r.getTime()),
                                ZoneId.systemDefault()
                        ),
                        r -> r.getValue() != null
                                ? ((Number) r.getValue()).doubleValue()
                                : 0.0,
                        (v1, v2) -> v2,              // 时间重复时取后者
                        LinkedHashMap::new           // 保留时间顺序
                ));
        return Result.ok(resultMap);
    }

    @Override
    public Result<Double> getHealthyScoreOfDevices() {
        //根据离线率，和异常事件的占比评价集群设备健康度
        Result<Double> offlineRate = getOfflineRate();
        Double offlineRateData = offlineRate.getData();
        // 获取总设备数
        Result<Integer> deviceNums = virtualMeterDeviceService.getDeviceNums();
        Integer nums = deviceNums.getData();
        if (nums == 0) {
            return Result.ok(0.0);
        }
        // 获取未处理的异常事件数
        int unhandledAbnormalEvents = ioTDeviceDataMapper.countUnhandledAbnormalEvents();

        // 计算异常事件率（每台设备的平均异常事件数，上限设为5）
        double abnormalEventRate = Math.min((double) unhandledAbnormalEvents / nums,
                WaterThresholdConstants.HEALTH_ABNORMAL_RATE_CAP);

        if (offlineRateData != null) {
            // 健康度评分计算：
            // 基础分100分
            // 离线率扣分：离线率 * 40分（离线率影响最大）
            // 异常事件扣分：异常事件率 * 12分（每台设备平均1个异常事件扣12分）
            double healthScore = WaterThresholdConstants.HEALTH_SCORE_BASE
                    - (offlineRateData * WaterThresholdConstants.HEALTH_OFFLINE_WEIGHT)
                    - (abnormalEventRate * WaterThresholdConstants.HEALTH_ABNORMAL_WEIGHT);
            // 确保分数在0-100范围内
            healthScore = Math.max(0.0, Math.min(WaterThresholdConstants.HEALTH_SCORE_BASE, healthScore));
            return Result.ok(keep2(healthScore));
        }
        return Result.fail(Double.NaN, ErrorCode.GET_HEALTHY_SCORE_ERROR.code(), ErrorCode.GET_HEALTHY_SCORE_ERROR.message());
    }

    @Override
    public Result<Collection<String>> getOffLineList(int campus) {
        Map<Object, Object> entries = redisTemplate.opsForHash().entries(RedisKeyConstants.ONLINE_MAP);
        Set<Object> ids = entries.keySet();

        Set<String> res = ids.stream()
                .map(Object::toString)
                .filter(id -> id.substring(1, 2)
                        //保留目标校区
                        .equals(String.valueOf(campus)) && id.startsWith(DeviceStatus.DEVICE_PREFIX_METER))
                .collect(Collectors.toSet());
        //全量列表
        Set<String> meters = redisTemplate.opsForSet().members(RedisKeyConstants.DEVICE_METER);
        assert meters != null;
        //移除其他校区的
        Set<String> collect = meters.stream()
                .filter(id -> id.substring(1, 2).equals(String.valueOf(campus)))
                .collect(Collectors.toSet());
        //移除在线列表
        collect.removeAll(res);
        return Result.ok(collect);
    }

    @Override
    public Result<Long> getCampusOnLineNum(int campus) {
        return Result.ok(redisTemplate.opsForHash()
                .entries(RedisKeyConstants.ONLINE_MAP)
                .keySet()
                .stream()
                .map(Object::toString)
                .filter(id -> id.substring(1, 2).equals(String.valueOf(campus))
                        && id.startsWith(DeviceStatus.DEVICE_PREFIX_METER)).count());
    }

    @Override
    public Result<Double> getPressureNow(String deviceId) {
        String cacheKey = RedisKeyConstants.WATER_PRESSURE_PREFIX + deviceId;
        String cached = redisTemplate.opsForValue().get(cacheKey);
        if (cached != null) {
            return Result.ok(Double.parseDouble(cached));
        }
        String fluxQuery = String.format("""
                from(bucket: "%s")
                |> range(start: -1m)
                |> filter(fn: (r) =>
                                r._measurement == "%s" and
                        r._field == "%s" and
                        r.%s == "%s"
                   )
                |> last()
                |> keep(columns: ["_time", "_value"])
                """, InfluxConstants.DEFAULT_BUCKET, InfluxConstants.MEASUREMENT_WATER_METER,
                InfluxConstants.FIELD_PRESSURE, InfluxConstants.TAG_DEVICE_ID, deviceId);
        Double pressure;
        try {
            pressure = influxDBClient.getQueryApi().query(fluxQuery).stream()
                    .flatMap(t -> t.getRecords().stream())
                    .map(r -> r.getValue() != null ? ((Number) r.getValue()).doubleValue() : 0)
                    .findFirst()
                    .orElse(0.0);
        } catch (Exception e) {
            throw new QueryFailedException("查询失败，请重试");
        }
        redisTemplate.opsForValue().set(cacheKey, String.valueOf(pressure), REALTIME_METRIC_TTL_SECONDS, TimeUnit.SECONDS);
        return Result.ok(pressure);
    }

    @Override
    public Result<Double> getTemNow(String deviceId) {
        String cacheKey = RedisKeyConstants.WATER_TEM_PREFIX + deviceId;
        String cached = redisTemplate.opsForValue().get(cacheKey);
        if (cached != null) {
            return Result.ok(Double.parseDouble(cached));
        }
        String fluxQuery = String.format("""
                from(bucket: "%s")
                |> range(start: -1m)
                |> filter(fn: (r) =>
                                r._measurement == "%s" and
                        r._field == "%s" and
                        r.%s == "%s"
                   )
                |> last()
                |> keep(columns: ["_time", "_value"])
                """, InfluxConstants.DEFAULT_BUCKET, InfluxConstants.MEASUREMENT_WATER_METER,
                InfluxConstants.FIELD_TEM, InfluxConstants.TAG_DEVICE_ID, deviceId);
        Double tem;
        try {
            tem = influxDBClient.getQueryApi().query(fluxQuery).stream()
                    .flatMap(t -> t.getRecords().stream())
                    .map(r -> r.getValue() != null ? ((Number) r.getValue()).doubleValue() : 0)
                    .findFirst()
                    .orElse(0.0);
        } catch (Exception e) {
            throw new QueryFailedException("查询失败，请重试");
        }
        redisTemplate.opsForValue().set(cacheKey, String.valueOf(tem), REALTIME_METRIC_TTL_SECONDS, TimeUnit.SECONDS);
        return Result.ok(tem);
    }

    @Override
    public Result<Double> getRate(int region, int campus) {
        //1 教学区
        //2 试验区
        //3 宿舍区
        AtomicDouble resOfEdu = new AtomicDouble(0.0);
        AtomicDouble resOfExp = new AtomicDouble(0.0);
        AtomicDouble resOfDom = new AtomicDouble(0.0);
        final int lastIndexOfEduBuilding = Integer.parseInt(Objects.requireNonNull(redisTemplate.opsForValue()
                .get(RedisKeyConstants.DEVICE_EDUCATION_BUILDINGS)));

        final int lastIndexOfExpBuilding = Integer.parseInt(Objects.requireNonNull(redisTemplate.opsForValue()
                .get(RedisKeyConstants.DEVICE_EXPERIMENT_BUILDINGS)));

        redisTemplate.opsForHash().entries(RedisKeyConstants.METER_TOTAL_USAGE).forEach((k, v) -> {
            int index = Integer.parseInt(k.toString().substring(2, 4));
            if (index <= lastIndexOfEduBuilding) {
                resOfEdu.addAndGet(Double.parseDouble(v.toString()));
            } else if (index <= lastIndexOfExpBuilding) {
                resOfExp.addAndGet(Double.parseDouble(v.toString()));
            } else {
                resOfDom.addAndGet(Double.parseDouble(v.toString()));
            }
        });

        double sum = resOfEdu.get() + resOfExp.get() + resOfDom.get();
        if (region == REGION_EDUCATION) {
            return Result.ok(resOfEdu.get() / sum);
        } else if (region == REGION_EXPERIMENT) {
            return Result.ok(resOfExp.get() / sum);
        } else {
            return Result.ok(resOfDom.get() / sum);
        }

    }

    @Override
    public Result<List<LocalDateTime>> getHighWaterUsageTime(int campus) {
        // 查询过去一天内，每30分钟用水数据（48个时间段）
        LocalDateTime now = LocalDateTime.now();

        // 生成时间段列表
        List<LocalDateTime[]> timeSlots = new ArrayList<>();
        for (int i = PEAK_SLOTS_MAX_INDEX; i >= 0; i--) {
            LocalDateTime start = now.minusMinutes((i + 1) * PEAK_START_STEP_MINUTES);
            LocalDateTime end = now.minusMinutes(i * PEAK_END_STEP_MINUTES);
            timeSlots.add(new LocalDateTime[]{start, end});
        }

        // 并行查询
        List<CompletableFuture<Map.Entry<Double, LocalDateTime>>> futures = timeSlots.stream()
                .map(slot -> CompletableFuture.supplyAsync(() -> {
                    String startStr = DateTimeFormatter.ISO_INSTANT.format(slot[0].atZone(ZoneId.systemDefault()).toInstant());
                    String endStr = DateTimeFormatter.ISO_INSTANT.format(slot[1].atZone(ZoneId.systemDefault()).toInstant());
                    try {
                        Result<Double> usage = getSchoolUsageFromDb(campus, startStr, endStr);
                        if (usage != null && usage.getData() != null) {
                            return new AbstractMap.SimpleEntry<>(usage.getData(), slot[0]);
                        }
                    } catch (Exception ignored) {
                    }
                    return (Map.Entry<Double, LocalDateTime>) null;
                }, pool))
                .toList();

        // 等待所有结果
        List<Map.Entry<Double, LocalDateTime>> usageList = futures
                .stream()
                .map(CompletableFuture::join)
                .filter(Objects::nonNull)
                .sorted((a, b) ->
                        b.getKey().compareTo(a.getKey())).toList();

        // 按照用水量进行排序（降序）

        // 取前3个高峰时段
        List<LocalDateTime> highUsageTimes = new ArrayList<>();
        for (int i = 0; i < Math.min(TOP_PEAK_COUNT, usageList.size()); i++) {
            highUsageTimes.add(usageList.get(i).getValue());
        }

        if (highUsageTimes.isEmpty()) {
            return Result.ok(null);
        }

        return Result.ok(highUsageTimes);
    }

    @Override
    public Result<Map<Integer, Double>> getCampusRate() {
        double[] res = new double[CampusEnum.MAX_CODE + 1];
        HashMap<Integer, Double> map = new HashMap<>();
        double sum = 0.0;
        CompletableFuture<Double>[] futures = new CompletableFuture[CampusEnum.MAX_CODE + 1];
        for (int i = CampusEnum.MIN_CODE; i <= CampusEnum.MAX_CODE; i++) {
            int finalI = i;
            futures[i] = CompletableFuture.supplyAsync(() -> getSchoolUsage(finalI, LocalDateTime.now().minusDays(1),
                    LocalDateTime.now()).getData());
        }
        for (int i = CampusEnum.MIN_CODE; i <= CampusEnum.MAX_CODE; i++) {
            res[i] = futures[i].join();
            sum += res[i];
        }
        for (int i = CampusEnum.MIN_CODE; i <= CampusEnum.MAX_CODE; i++) {
            if (sum == 0) {
                map.put(i, Double.NaN);
            } else {
                map.put(i, res[i] / sum);
            }

        }
        return Result.ok(map);
    }

    @Override
    public Result<ToAIBO> getRecentWeekUsage() {
        LocalDateTime startDate = LocalDateTime.now().minusDays(RECENT_WEEK_DAYS);

        List<Double> HY = new ArrayList<>();
        List<Double> LH = new ArrayList<>();
        List<Double> JH = new ArrayList<>();

        // 查询三个校区的数据
        for (int school = CampusEnum.MIN_CODE; school <= CampusEnum.MAX_CODE; school++) {
            List<WaterUsageRecord> records = waterUsageRecordMapper.selectRecentRecords(school, startDate);
            List<Double> usageList = records.stream()
                    .map(WaterUsageRecord::getUsage)
                    .collect(Collectors.toList());

            if (school == CampusEnum.HUAYUAN.getCode()) {
                HY = usageList;
            } else if (school == CampusEnum.LONGZIHU.getCode()) {
                LH = usageList;
            } else {
                JH = usageList;
            }
        }

        ToAIBO toAIBO = new ToAIBO();
        toAIBO.setHY(HY);
        toAIBO.setLH(LH);
        toAIBO.setJH(JH);
        return Result.ok(toAIBO);
    }

    @Override
    public Result<Double> getQualityRate() {
        Set<String> members = redisTemplate.opsForSet().members(RedisKeyConstants.DEVICE_SENSOR);
        AtomicInteger cnt = new AtomicInteger(0);
        assert members != null;
        double n = members.size();
        members.forEach(id -> {
            Double score = getWaterQualityScore(id).getData();
            // Python 调用失败时返回 NaN，不能把 NaN 当成合格，否则页面会显示 100%。
            if (score == null || !Double.isFinite(score) || score <= WaterThresholdConstants.WATER_QUALITY_FAIL_SCORE) {
                cnt.getAndAdd(1);
            }
        });
        if (cnt.get() == 0) {
            return Result.ok(1.0);
        } else {
            return Result.ok(1 - cnt.get() / n);
        }
    }

    @Override
    public Result<Map<String, Double>> getSwings() {
        LocalDateTime now = LocalDateTime.now();
        //结果映射集，每个学校的用水波动指数
        Map<String, Double> result = new HashMap<>();
        for (int i = CampusEnum.MIN_CODE; i <= CampusEnum.MAX_CODE; i++) {
            List<Double> points = new ArrayList<>();
            //采集次数
            for (int j = SWING_SAMPLE_COUNT; j >= 1; j--) {
                // 从旧到新，保证时序正确
                DateFormatBo dateFormatBo = getDateFormatBo(
                        //采集粒度是40秒
                        now.minusSeconds((long) j * SWING_SAMPLE_SECONDS),
                        now.minusSeconds((long) (j - 1) * SWING_SAMPLE_SECONDS)
                );
                Double usage = getSchoolUsageFromDb(i, dateFormatBo.startTime, dateFormatBo.endTime).getData();
                if (usage == null) {
                    return Result.ok(Collections.emptyMap(), Result.SUCCESS_CODE, "设备开启时间较短，暂无法分析");
                }
                double data = keep2(usage);
                if (data != 0) {
                    points.add(data);
                }

            }
//            System.out.println(points);
            double index = calcFluctuationIndex(points.toArray(new Double[0]));
            result.put(RedisKeyConstants.SCHOOL_PREFIX + i, index);
        }
        return Result.ok(result);
    }

    @Override
    public Result<Double> getUnNormalUsage(int campus) {
        double res = 0;
        // 从当天晚上22点整开始
        LocalDateTime night = LocalDateTime.now()
                .withHour(WaterThresholdConstants.NIGHT_START_HOUR)
                .withMinute(0)
                .withSecond(0);
        //从当天的晚上10点开始，到早上5点，每十分钟查询一次数据库。
        //如果得到的用水量超过阈值，则认为异常
        for (int j = NIGHT_TOTAL_MINUTES / NIGHT_WINDOW_STEP_MINUTES; j >= NIGHT_WINDOW_STEP_MINUTES; j -= NIGHT_WINDOW_STEP_MINUTES) {
            LocalDateTime start = night.minusMinutes((long) j * NIGHT_WINDOW_STEP_MINUTES);
            LocalDateTime end = night.minusMinutes((long) (j - 1) * NIGHT_WINDOW_STEP_MINUTES);
            //转换为influxdb要求的格式
            DateFormatBo dateFormatBo = getDateFormatBo(start, end);
            Result<Double> usage = getSchoolUsageFromDb(campus, dateFormatBo.startTime, dateFormatBo.endTime);
            Double data = usage.getData();
            data = data == null ? 0.00 : data;
            if (data >= WaterThresholdConstants.NIGHT_ABNORMAL_USAGE_THRESHOLD) {
                res += data;
            }
        }
        return Result.ok(res);
    }

    @Override
    public ResponseEntity<byte[]> getDeviceDatas(String deviceCode) {
        int maxSize = serviceConfig.getMaxSize();
        try {
            // 校验设备编号
            if (deviceCode == null || deviceCode.trim().isEmpty()) {
                return ResponseEntity.badRequest()
                        .header(HeaderConstants.CONTENT_TYPE, HeaderConstants.APPLICATION_JSON)
                        .body(("{\"code\":\"" + ErrorCode.SYSTEM_ERROR.code() + "\",\"message\":\"设备编号不能为空\"}").getBytes());
            }

            // 查询设备数据
            LambdaQueryWrapper<IotDeviceData> queryWrapper = new LambdaQueryWrapper<>();
            queryWrapper.eq(IotDeviceData::getDeviceCode, deviceCode)
                    .orderByDesc(IotDeviceData::getCollectTime);
            
            // 使用分页查询，避免SQL注入
            int safeSize = Math.max(1, Math.min(maxSize, EXPORT_MAX_SAFE_SIZE)); // 安全限制：1-10000条
            Page<IotDeviceData> page = new Page<>(1, safeSize);
            IPage<IotDeviceData> deviceDataPage = baseMapper.selectPage(page, queryWrapper);
            List<IotDeviceData> deviceDataList = deviceDataPage.getRecords();

            if (deviceDataList.isEmpty()) {
                return ResponseEntity.ok()
                        .header(HeaderConstants.CONTENT_TYPE, HeaderConstants.APPLICATION_JSON)
                        .body(("{\"code\":\"" + ErrorCode.SYSTEM_ERROR.code() + "\",\"message\":\"未找到设备数据\"}").getBytes());
            }

            // 转换为Map列表用于Excel导出
            List<Map<String, Object>> dataList = deviceDataList.stream()
                    .map(data -> {
                        Map<String, Object> map = new HashMap<>();
                        map.put("deviceCode", data.getDeviceCode());
                        map.put("deviceType", data.getDeviceType());
                        map.put("collectTime", data.getCollectTime());
                        map.put("dataPayload", data.getDataPayload());
                        map.put("createTime", data.getCreateTime());
                        return map;
                    })
                    .collect(Collectors.toList());

            // 使用工具类导出Excel
            return ExcelExportUtil.exportDeviceDataToExcel(deviceCode, dataList);

        } catch (Exception e) {
            log.error("导出设备数据报表失败: {}", e.getMessage(), e);
            return ResponseEntity.internalServerError()
                    .header(HeaderConstants.CONTENT_TYPE, HeaderConstants.APPLICATION_JSON)
                    .body(("{\"code\":\"" + ErrorCode.SYSTEM_ERROR.code() + "\",\"message\":\"" + e.getMessage() + "\"}").getBytes());
        }
    }

    /**
     * 环比波动均值
     * <p>
     * index = mean(|x[t] - x[t-1]| / x[t-1]) * 100
     */
    private double calcFluctuationIndex(Double... values) {
        if (values == null || values.length < 2) return 0.0;

        double sum = 0.0;
        int count = 0;

        for (int i = 1; i < values.length; i++) {
            Double prev = values[i - 1];
            Double curr = values[i];
            if (prev == null || curr == null || prev == 0) continue;
            sum += Math.abs(curr - prev) / prev;
            count++;
        }

        return count == 0 ? 0.0 : (sum / count) * PERCENT_SCALE;
    }

    /**
     * 获取历史校区用水量（带缓存）
     * 分级缓存策略：历史数据使用独立缓存，TTL为2小时
     */
    private Result<Double> getHistoricalSchoolUsageWithCache(int school, String startTime, String endTime) {
        String cacheKey = buildHistoricalCacheKey(school, startTime, endTime);

        // 先尝试从缓存获取
        String cachedData = redisTemplate.opsForValue().get(cacheKey);
        if (cachedData != null) {
            try {
                double cachedUsage = Double.parseDouble(cachedData);
                if (Double.isFinite(cachedUsage) && cachedUsage >= 0) {
                    return Result.ok(cachedUsage);
                }
            } catch (NumberFormatException e) {
                log.info("缓存数据格式异常，key: {}, value: {}", cacheKey, cachedData);
            }
            // 删除 null、NaN、负数和其他异常缓存，避免异常值持续返回。
            redisTemplate.delete(cacheKey);
        }

        // 缓存未命中，使用分布式锁防止缓存击穿
        RLock lock = redissonClient.getLock(RedisKeyConstants.HISTORICAL_USAGE_LOCK_PREFIX + school);
        try {
            if (lock.tryLock(HISTORICAL_LOCK_WAIT_SECONDS, TimeUnit.SECONDS)) {
                // 双重检查，防止其他线程已经设置了缓存
                cachedData = redisTemplate.opsForValue().get(cacheKey);
                if (cachedData != null) {
                    try {
                        double data = Double.parseDouble(cachedData);
                        if (Double.isFinite(data) && data >= 0) {
                            return Result.ok(data);
                        }
                    } catch (NumberFormatException e) {
                        log.info("历史用水量缓存不是数字，key: {}, value: {}", cacheKey, cachedData);
                    }
                    redisTemplate.delete(cacheKey);
                }
                // 查询数据库并缓存结果
                Result<Double> dbResult = getSchoolUsageFromDb(school, startTime, endTime);
                double usage = dbResult.getData() != null && Double.isFinite(dbResult.getData())
                        && dbResult.getData() >= 0 ? dbResult.getData() : 0.0;
                redisTemplate.opsForValue().set(cacheKey, String.valueOf(usage), Duration.ofHours(HISTORICAL_CACHE_TTL_HOURS));
                return dbResult;
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.error("获取分布式锁被中断, school: {}", school);
        } catch (Exception e) {
            log.error("查询历史用水量异常, school: {}", school, e);
        } finally {
            if (lock.isHeldByCurrentThread()) {
                lock.unlock();
            }
        }
        // 锁获取失败时返回稳定的降级值，避免 NaN 传到前端。
        log.warn("获取历史用水量锁失败，返回0，school: {}", school);
        return Result.ok(0.0);
    }

    private String buildRealtimeSchoolUsageCacheKey(int school, String startTime, String endTime) {
        return String.format(RedisKeyConstants.SCHOOL_USAGE_KEY_PATTERN, school,
                startTime.replaceAll("[:.]", "-"),
                endTime.replaceAll("[:.]", "-"));
    }

    /**
     * 构建历史数据缓存键
     */
    private String buildHistoricalCacheKey(int school, String startTime, String endTime) {
        return String.format(RedisKeyConstants.HISTORICAL_USAGE_KEY_PATTERN, school,
                startTime.replaceAll("[:.]", "-"),
                endTime.replaceAll("[:.]", "-"));
    }
}
