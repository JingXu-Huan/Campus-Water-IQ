package com.ncwu.repairservice.service.impl;

import com.alibaba.fastjson2.JSON;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.ncwu.common.apis.repair_service.DeviceReservationServiceApi;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.domain.dto.UserReportDTO;
import com.ncwu.common.domain.vo.Result;
import com.ncwu.common.enums.ReservationStatusEnum;
import com.ncwu.repairservice.entity.domain.DeviceUser;
import com.ncwu.repairservice.entity.po.DeviceReservation;
import com.ncwu.repairservice.entity.vo.IotDeviceEventVo;
import com.ncwu.repairservice.entity.vo.UserReportVO;
import com.ncwu.repairservice.mapper.DeviceReservationMapper;
import com.ncwu.repairservice.mapper.DeviceUserMapper;
import com.ncwu.repairservice.mapper.IoTDeviceMapper;
import com.ncwu.repairservice.service.IDeviceReservationService;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.apache.dubbo.config.annotation.DubboService;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

import static com.ncwu.common.utils.Utils.getExecutorPools;

/**
 * <p>
 * 智能报修/预约表 服务实现类
 * </p>
 *
 * @author author
 * @since 2026-01-11
 */
@Service
@RequiredArgsConstructor
@DubboService(version = "1.0.0",interfaceClass = DeviceReservationServiceApi.class)
public class DeviceReservationServiceImpl extends ServiceImpl<DeviceReservationMapper, DeviceReservation>
        implements IDeviceReservationService ,DeviceReservationServiceApi{

    private static final int WORKER_CORE_POOL_SIZE = 10;
    private static final int WORKER_MAX_POOL_SIZE = 10;
    private static final int WORKER_KEEP_ALIVE_SECONDS = 120;
    private static final int WORKER_QUEUE_CAPACITY = 1000;
    private static final long REPORT_CACHE_BASE_TTL_SECONDS = 120L;
    private static final int REPORT_CACHE_JITTER_SECONDS = 30;
    private static final long EMPTY_CACHE_TTL_MINUTES = 10L;

    private final RedissonClient redissonClient;
    private final DeviceReservationMapper deviceReservationMapper;
    private final StringRedisTemplate redisTemplate;
    private final DeviceUserMapper deviceUserMapper;
    private final IoTDeviceMapper ioTDeviceMapper;
    private ExecutorService pool;

    @PostConstruct
    public void init() {
        pool = getExecutorPools("userReport-work-Thread",
                WORKER_CORE_POOL_SIZE, WORKER_MAX_POOL_SIZE, WORKER_KEEP_ALIVE_SECONDS, WORKER_QUEUE_CAPACITY);
    }

    @Override
    public Result<Boolean> addAReport(UserReportDTO userReportDTO) {
        String deviceCode = userReportDTO.getDeviceCode();
        String uid = userReportDTO.getUid();
        int type = Integer.parseInt(deviceCode.substring(0, 1));
        DeviceReservation deviceReservation = getDeviceReservation(userReportDTO, deviceCode, type);
        LambdaQueryWrapper<DeviceReservation> eq = new LambdaQueryWrapper<DeviceReservation>()
                .eq(DeviceReservation::getReporterName, userReportDTO.getReportName())
                .eq(DeviceReservation::getDeviceCode, userReportDTO.getDeviceCode())
                .eq(DeviceReservation::getStatus, userReportDTO.getStatus())
                .eq(DeviceReservation::getFaultDesc, userReportDTO.getDesc());

        RLock lock = redissonClient.getLock(RedisKeyConstants.USER_ADD_RESERVATION_PREFIX + uid);
        lock.lock();
        try {
            if (this.exists(eq)) {
                return Result.fail(false, "当前报修单已存在");
            }
            else save(deviceReservation);
        } finally {
            lock.unlock();
        }
        return Result.ok(true);
    }

    private static DeviceReservation getDeviceReservation(UserReportDTO userReportDTO, String deviceCode, int type) {
        int campusNo = Integer.parseInt(deviceCode.substring(1, 2));
        int buildingNo = Integer.parseInt(deviceCode.substring(2, 4));
        int floorNo = Integer.parseInt(deviceCode.substring(4, 6));
        int unitNo = Integer.parseInt(deviceCode.substring(6, 9));
        DeviceReservation deviceReservation = new DeviceReservation();
        deviceReservation.setDeviceType(type);
        deviceReservation.setDeviceCode(deviceCode);
        deviceReservation.setCampusNo(campusNo);
        deviceReservation.setBuildingNo(String.valueOf(buildingNo));
        deviceReservation.setFloorNo(String.valueOf(floorNo));
        deviceReservation.setUnitNo(String.valueOf(unitNo));
        deviceReservation.setReporterName(userReportDTO.getReportName());
        deviceReservation.setContactInfo(userReportDTO.getContactInfo());
        deviceReservation.setFaultDesc(userReportDTO.getDesc());
        deviceReservation.setSeverity(userReportDTO.getSeverity());
        deviceReservation.setStatus(userReportDTO.getStatus());
        deviceReservation.setRemark(userReportDTO.getRemark());
        return deviceReservation;
    }

    // 分页查询示例
    @Override
    public Result<List<UserReportVO>> getDeviceReportByStatus(String status, int pageNum, int pageSize) {
        //尝试查询缓存
        String s = redisTemplate.opsForValue().get(RedisKeyConstants.REPORT_BY_STATUS_PREFIX + status);
        //反序列化回源对象
        if (s != null) {
            return Result.ok(JSON.parseArray(s, UserReportVO.class).stream().toList());
        }
        //尝试查询数据库
        else {
            Page<DeviceReservation> page = new Page<>(pageNum, pageSize);
            IPage<DeviceReservation> result = this.lambdaQuery()
                    .eq(DeviceReservation::getStatus, status)
                    .page(page);
            List<UserReportVO> voList = result.getRecords().stream()
                    .map(this::toVO)
                    .toList();
            //异步写入 redis
            pool.submit(() -> redisTemplate.opsForValue().set(RedisKeyConstants.REPORT_BY_STATUS_PREFIX + status,
                    JSON.toJSONString(voList),
                    REPORT_CACHE_BASE_TTL_SECONDS + ThreadLocalRandom.current().nextInt(REPORT_CACHE_JITTER_SECONDS),
                    TimeUnit.SECONDS));
            return Result.ok(voList);
        }
    }

    @Override
    public Result<List<UserReportVO>> getUserReportByUserName(String userName) {
        //查询 redis
        String s = redisTemplate.opsForValue().get(RedisKeyConstants.USER_REPORT_BY_USERNAME_PREFIX + userName);
        if (s != null) {
            if (s.isEmpty()) {
                return Result.ok(Collections.emptyList());
            }
            return Result.ok(JSON.parseArray(s, UserReportVO.class).stream().toList());
        } else {
            LambdaQueryWrapper<DeviceReservation> eq = new LambdaQueryWrapper<DeviceReservation>()
                    .eq(DeviceReservation::getReporterName, userName);
            List<UserReportVO> list = this.list(eq).stream().map(this::toVO).toList();
            if (list.isEmpty()) {
                // 缓存空结果防止缓存穿透
                redisTemplate.opsForValue().set(RedisKeyConstants.USER_REPORT_BY_USERNAME_PREFIX + userName, "",
                        EMPTY_CACHE_TTL_MINUTES, TimeUnit.MINUTES);
                return Result.ok(Collections.emptyList());
            }
            pool.submit(() -> redisTemplate.opsForValue()
                    .set(RedisKeyConstants.USER_REPORT_BY_USERNAME_PREFIX + userName, JSON.toJSONString(list),
                            REPORT_CACHE_BASE_TTL_SECONDS + ThreadLocalRandom.current().nextInt(REPORT_CACHE_JITTER_SECONDS),
                            TimeUnit.SECONDS));
            return Result.ok(list);
        }
    }

    @Override
    public Result<Boolean> cancelReport(List<String> deviceReservationId) {
        LambdaUpdateWrapper<DeviceReservation> wrapper = new LambdaUpdateWrapper<>();
        wrapper.in(DeviceReservation::getId, deviceReservationId);
        wrapper.set(DeviceReservation::getStatus, ReservationStatusEnum.STATUS_CANCELLED);
        boolean update = update(wrapper);
        if (update) {
            return Result.ok(true);
        } else return Result.fail(false);
    }

    @Override
    public Result<List<UserReportVO>> listByDeviceCode(Collection<String> deviceCode, int pageNum, int pageSize) {
        //从redis查询
        String s = redisTemplate.opsForValue().get(RedisKeyConstants.DEVICE_REPORT_BY_CODE_PREFIX + deviceCode);
        if (s != null) {
            return Result.ok(JSON.parseArray(s, UserReportVO.class).stream().toList());
        } else {
            Page<DeviceReservation> page = new Page<>(pageNum, pageSize);
            IPage<DeviceReservation> result = this.lambdaQuery()
                    .eq(DeviceReservation::getDeviceCode, deviceCode)
                    .page(page);
            List<UserReportVO> voList = result.getRecords().stream()
                    .map(this::toVO)
                    .collect(Collectors.toList());
            //写入redis
            pool.submit(() -> redisTemplate.opsForValue()
                    .set(RedisKeyConstants.DEVICE_REPORT_BY_CODE_PREFIX + deviceCode, JSON.toJSONString(voList),
                            REPORT_CACHE_BASE_TTL_SECONDS + ThreadLocalRandom.current().nextInt(REPORT_CACHE_JITTER_SECONDS),
                            TimeUnit.SECONDS));
            return Result.ok(voList);
        }
    }

    @Override
    public Result<List<UserReportVO>> getDeviceReportByDeviceCode(String deviceCode) {
        //查询 redis
        String s = redisTemplate.opsForValue().get(RedisKeyConstants.DEVICE_REPORT_BY_CODE_PREFIX + deviceCode);
        if (s != null) {
            return Result.ok(JSON.parseArray(s, UserReportVO.class).stream().toList());
        } else {
            LambdaQueryWrapper<DeviceReservation> eq = new LambdaQueryWrapper<DeviceReservation>()
                    .eq(DeviceReservation::getDeviceCode, deviceCode);
            List<UserReportVO> list = this.list(eq).stream().map(this::toVO).toList();
            pool.submit(() -> redisTemplate.opsForValue()
                    .set(RedisKeyConstants.DEVICE_REPORT_BY_CODE_PREFIX + deviceCode, JSON.toJSONString(list),
                            REPORT_CACHE_BASE_TTL_SECONDS + ThreadLocalRandom.current().nextInt(REPORT_CACHE_JITTER_SECONDS),
                            TimeUnit.SECONDS));
            return Result.ok(list);
        }
    }

    @Override
    public Result<Boolean> changeStatus(String newStatus, String deviceReservationId) {
        String originalStatus = lambdaQuery().eq(DeviceReservation::getId, deviceReservationId)
                .select(DeviceReservation::getStatus).one().getStatus();
        LambdaUpdateWrapper<DeviceReservation> set = new LambdaUpdateWrapper<DeviceReservation>()
                .eq(DeviceReservation::getId, deviceReservationId)
                .set(DeviceReservation::getStatus, newStatus);
        this.update(set);
        pool.submit(() -> {
            redisTemplate.delete(RedisKeyConstants.REPORT_BY_STATUS_PREFIX + newStatus);
            redisTemplate.delete(RedisKeyConstants.REPORT_BY_STATUS_PREFIX + originalStatus);
        });
        return Result.ok(true);
    }

    @Override
    public Result<List<UserReportVO>> getDeviceReportByUid(String uid, int pageNum, int pageSize) {
        //查询该用户名下所有设备
        LambdaQueryWrapper<DeviceUser> eq = new LambdaQueryWrapper<DeviceUser>().eq(DeviceUser::getUid, uid);
        Set<String> ids = deviceUserMapper.selectList(eq)
                .stream().map(DeviceUser::getDeviceCode).collect(Collectors.toSet());
        //分页查询这些设备的报修记录
        return listByDeviceCode(ids, pageNum, pageSize);
    }

    @Override
    public Result<Long> getAllUnClosedNums() {
        Long res = deviceReservationMapper.countUnClosed();
        return Result.ok(res);
    }

    @Override
    public Result<List<IotDeviceEventVo>> getCampusWarnings(int campus) {
        return Result.ok(ioTDeviceMapper.getCampusWarnings(campus));
    }

    private UserReportVO toVO(DeviceReservation deviceReservation) {
        UserReportVO vo = new UserReportVO();
        vo.setId(deviceReservation.getId().toString());
        vo.setDeviceCode(deviceReservation.getDeviceCode());
        vo.setReportName(deviceReservation.getReporterName());
        vo.setContactInfo(deviceReservation.getContactInfo());
        vo.setDesc(deviceReservation.getFaultDesc());
        vo.setSeverity(deviceReservation.getSeverity());
        vo.setStatus(deviceReservation.getStatus());
        vo.setRemark(deviceReservation.getRemark());
        vo.setCreatedAt(deviceReservation.getCreatedAt());
        vo.setUpdatedAt(deviceReservation.getUpdatedAt());
        return vo;
    }
}




