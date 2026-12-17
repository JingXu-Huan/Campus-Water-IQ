package com.ncwu.repairservice.controller;


import com.ncwu.common.Constants.DeviceStatus;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.constant.RegexConstants;
import com.ncwu.common.domain.dto.UserReportDTO;
import com.ncwu.common.domain.vo.Result;
import com.ncwu.common.enums.ErrorCode;
import com.ncwu.repairservice.entity.vo.UserReportVO;
import com.ncwu.repairservice.mapper.DeviceRegistryMapper;
import com.ncwu.repairservice.service.IDeviceReservationService;
import com.ncwu.repairservice.tools.Utils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.web.bind.annotation.*;

import javax.validation.constraints.NotNull;
import javax.validation.constraints.Pattern;
import java.util.Collections;
import java.util.List;

import static com.ncwu.repairservice.tools.Utils.isUnValidDeviceId;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/2/4
 */
@Slf4j
@RestController
@RequestMapping("/user-report")
@RequiredArgsConstructor
public class UserReportController {

    private final IDeviceReservationService deviceReservationService;
    private final StringRedisTemplate redisTemplate;
    private final DeviceRegistryMapper deviceRegistryMapper;

    /**
     * 用户上报设备异常报修单
     */
    @PostMapping("/report")
    public Result<Boolean> userReport(@RequestBody @NotNull UserReportDTO userReportDTO) {
        String deviceCode = userReportDTO.getDeviceCode();
        //校验设备编码合法性
        boolean cachedDevice = !Utils.isUnValidDeviceId(List.of(deviceCode), redisTemplate);
        if (!cachedDevice && !deviceRegistryMapper.existsByDeviceCode(deviceCode))
            return Result.fail(false, ErrorCode.PARAM_VALIDATION_ERROR.code(),
                    "设备编号不存在，请检查后重试");
        if (!cachedDevice) {
            String registry = deviceCode.startsWith(DeviceStatus.DEVICE_PREFIX_METER)
                    ? RedisKeyConstants.DEVICE_METER : RedisKeyConstants.DEVICE_SENSOR;
            redisTemplate.opsForSet().add(registry, deviceCode);
        }
        return deviceReservationService.addAReport(userReportDTO);
    }

    /**
     * 用户取消自己的报修单
     */
    @DeleteMapping("/cancel")
    public Result<Boolean> cancelReport(@RequestParam @NotNull List<String> deviceReservationId) {
        return deviceReservationService.cancelReport(deviceReservationId);
    }

    /**
     * 用户修改报修单的状态
     */
    @GetMapping("/changeStatus")
    public Result<Boolean> changeStatus(@Pattern(regexp = RegexConstants.RESERVATION_STATUS_USER_REGEX,
                                                message = "status 只能是 " + "DRAFT、CONFIRMED、CANCELLED") String status,
                                        String deviceReservationId) {
        return deviceReservationService.changeStatus(status, deviceReservationId);
    }

    /**
     * 用户查询自己的设备的所有报修记录
     */
    @GetMapping("/getByUid")
    public Result<List<UserReportVO>> getDeviceReportByUid(String uid, int pageNum, int pageSize) {

        if (isUnValidDeviceId(List.of(uid), redisTemplate))
            return Result.fail(Collections.emptyList(), ErrorCode.PARAM_VALIDATION_ERROR.code(),
                    ErrorCode.PARAM_VALIDATION_ERROR.message());
        return deviceReservationService.getDeviceReportByUid(uid, pageNum, pageSize);
    }
}



