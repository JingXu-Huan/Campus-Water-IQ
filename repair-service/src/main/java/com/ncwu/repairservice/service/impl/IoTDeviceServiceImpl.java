package com.ncwu.repairservice.service.impl;


import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.ncwu.common.apis.warning_service.EventInterFace;
import com.ncwu.common.domain.vo.Result;
import com.ncwu.common.domain.IotDeviceEvent;
import com.ncwu.common.enums.CampusEnum;
import com.ncwu.common.enums.ErrorCode;
import com.ncwu.repairservice.mapper.IoTDeviceMapper;
import com.ncwu.repairservice.service.IoTDeviceService;
import lombok.RequiredArgsConstructor;
import org.apache.dubbo.config.annotation.DubboService;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/2/1
 */
@Service
@RequiredArgsConstructor
@DubboService(version = "1.0.0",interfaceClass = EventInterFace.class)
public class IoTDeviceServiceImpl extends ServiceImpl<IoTDeviceMapper, IotDeviceEvent> implements IoTDeviceService ,
        EventInterFace {
    private final IoTDeviceMapper ioTDeviceMapper;

    @Override
    public Result<Boolean> addNewEvent(IotDeviceEvent iotDeviceEvent) {
        ioTDeviceMapper.insert(iotDeviceEvent);
        return Result.ok(true);
    }

    @Override
    public com.ncwu.common.domain.vo.Result<Boolean> dissMissWarning(List<String> ids) {
        //这里清除的是系统内部检测到的的告警信息，并不是用户的报修单。
        //如果确定某些系统告警已经消除，则可调用此方法。
        ioTDeviceMapper.deleteByIds(ids);
        return com.ncwu.common.domain.vo.Result.ok(true);
    }

    @Override
    public com.ncwu.common.domain.vo.Result<Boolean> dissMissAllWarnings(Integer campus) {
        if (!CampusEnum.isValid(campus)) {
            return com.ncwu.common.domain.vo.Result.fail(false, ErrorCode.BAD_REQUEST.code(), "校区参数无效");
        }
        ioTDeviceMapper.deleteByCampus(campus);
        return com.ncwu.common.domain.vo.Result.ok(true);
    }

    @Override
    public com.ncwu.common.domain.vo.Result<Integer> getAllWarningsNum() {
        int cnt = ioTDeviceMapper.selectAllNums();
        return com.ncwu.common.domain.vo.Result.ok(cnt);
    }

}
