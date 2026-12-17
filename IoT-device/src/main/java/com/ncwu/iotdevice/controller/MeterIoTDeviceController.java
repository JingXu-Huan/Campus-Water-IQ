package com.ncwu.iotdevice.controller;

import com.ncwu.common.Constants.DeviceStatus;
import com.ncwu.common.annotation.RequireRole;
import com.ncwu.common.constant.RegexConstants;
import com.ncwu.common.domain.vo.Result;
import com.ncwu.common.domain.dto.IdsDTO;
import com.ncwu.common.enums.ErrorCode;
import com.ncwu.common.enums.UserRoleEnum;
import com.ncwu.iotdevice.service.VirtualMeterDeviceService;
import com.ncwu.iotdevice.utils.Utils;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;


/**
 * 智能水表的控制器
 *
 * @author jingxu
 * @version 1.0.0
 * @since 2025/12/25
 */
@Validated
@RestController
@RequestMapping("/simulator/meter")
@RequiredArgsConstructor
public class MeterIoTDeviceController {

    private final VirtualMeterDeviceService virtualMeterDeviceService;
    private final Utils utils;

    /**
     * 开启所有水表
     */
    @RequireRole(value = {UserRoleEnum.CODE_MAINTAINER, UserRoleEnum.CODE_ADMIN}, names = {"运维", "管理员"})
    @GetMapping("/startAll")
    public Result<String> startAllSimulator() {
        return virtualMeterDeviceService.start();
    }

    /**
     * 单设备或设备列表开始模拟任务
     */
    @RequireRole(value = {UserRoleEnum.CODE_MAINTAINER, UserRoleEnum.CODE_ADMIN}, names = {"运维", "管理员"})
    @PostMapping("/startList")
    public Result<String> startListSimulator(@RequestBody @Valid IdsDTO ids) {
        List<@NotBlank(message = "设备ID不能为空") @Pattern(
                regexp = RegexConstants.DEVICE_ID_REGEX,
                message = "设备ID格式错误"
        ) String> list = ids.getIds();
        if (utils.hasInvalidDevice(DeviceStatus.DEVICE_KIND_METER, list)) {
            return Result.fail(ErrorCode.PARAM_VALIDATION_ERROR.code(), ErrorCode.PARAM_VALIDATION_ERROR.message());
        }
        return virtualMeterDeviceService.startList(ids.getIds());
    }


    /**
     * 停止所有水表上报任务
     */
    @RequireRole(value = {UserRoleEnum.CODE_MAINTAINER, UserRoleEnum.CODE_ADMIN}, names = {"运维", "管理员"})
    @GetMapping("/endAll")
    public Result<String> endAll() {
        return virtualMeterDeviceService.stopSimulation();
    }

    /**
     * 单设备或设备列表停止模拟任务
     *
     * @param ids 设备列表
     */
    @RequireRole(value = {UserRoleEnum.CODE_MAINTAINER, UserRoleEnum.CODE_ADMIN}, names = {"运维", "管理员"})
    @PostMapping("/endList")
    public Result<String> endList(@NotNull @RequestBody @Valid IdsDTO ids) {
        List<@NotBlank(message = "设备ID不能为空") @Pattern(
                regexp = RegexConstants.DEVICE_ID_REGEX,
                message = "设备ID格式错误"
        ) String> list = ids.getIds();
        if (utils.hasInvalidDevice(DeviceStatus.DEVICE_KIND_METER, list)) {
            return Result.fail(ErrorCode.PARAM_VALIDATION_ERROR.code(), ErrorCode.PARAM_VALIDATION_ERROR.message());
        }
        return virtualMeterDeviceService.listStopSimulation(ids.getIds());
    }

    /**
     * 单设备或设备列表下线
     *
     * @param ids 设备列表
     */
    @RequireRole(value = {UserRoleEnum.CODE_MAINTAINER, UserRoleEnum.CODE_ADMIN}, names = {"运维", "管理员"})
    @PostMapping("/offLine")
    public Result<String> offline(@RequestBody @Valid IdsDTO ids) {
        List<@NotBlank(message = "设备ID不能为空") @Pattern(
                regexp = RegexConstants.DEVICE_ID_REGEX,
                message = "设备ID格式错误"
        ) String> list = ids.getIds();
        if (utils.hasInvalidDevice(DeviceStatus.DEVICE_KIND_METER, list)) {
            return Result.fail(ErrorCode.PARAM_VALIDATION_ERROR.code(), ErrorCode.PARAM_VALIDATION_ERROR.message());
        }
        return virtualMeterDeviceService.offline(ids.getIds());
    }

    /**
     * 单设备或设备列表关闭阀门
     *
     * @param ids 设备列表
     */
    @RequireRole(value = {UserRoleEnum.CODE_MAINTAINER, UserRoleEnum.CODE_ADMIN}, names = {"运维", "管理员"})
    @PostMapping("/closeTheValve")
    public Result<String> closeValue(@NotNull @NotEmpty @RequestBody List<@NotBlank(message = "设备ID不能为空") @Pattern(
            regexp = RegexConstants.DEVICE_ID_REGEX,
            message = "设备ID格式错误"
    ) String> ids) {
        if (utils.hasInvalidDevice(DeviceStatus.DEVICE_KIND_METER, ids)) {
            return Result.fail(ErrorCode.PARAM_VALIDATION_ERROR.code(), ErrorCode.PARAM_VALIDATION_ERROR.message());
        }
        return virtualMeterDeviceService.closeValue(ids);
    }

    /**
     * 单设备或设备列表开启阀门
     *
     * @param ids 设备列表
     */
    @RequireRole(value = {UserRoleEnum.CODE_MAINTAINER, UserRoleEnum.CODE_ADMIN}, names = {"运维", "管理员"})
    @PostMapping("/openTheValve")
    public Result<String> openValue(@NotNull @NotEmpty @RequestBody List<@NotBlank(message = "设备ID不能为空") @Pattern(
            regexp = RegexConstants.DEVICE_ID_REGEX,
            message = "设备ID格式错误"
    ) String> ids) {
        if (utils.hasInvalidDevice(DeviceStatus.DEVICE_KIND_METER, ids)) {
            return Result.fail(ErrorCode.PARAM_VALIDATION_ERROR.code(), ErrorCode.PARAM_VALIDATION_ERROR.message());
        }
        return virtualMeterDeviceService.open(ids);
    }

    /**
     * 所有设备开启阀门
     */
    @GetMapping("/openAllValues")
    public Result<String> openAllValues() {
        return virtualMeterDeviceService.openAllValue();
    }

    /**
     * 所有设备关闭阀门
     */
    @GetMapping("/closeAllValues")
    public Result<String> closeAllValues() {
        return virtualMeterDeviceService.closeAllValue();
    }

}