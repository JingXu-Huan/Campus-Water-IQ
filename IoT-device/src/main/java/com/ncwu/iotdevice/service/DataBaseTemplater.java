package com.ncwu.iotdevice.service;


import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.ncwu.common.constant.MqTopicConstants;
import com.ncwu.iotdevice.domain.entity.VirtualDevice;
import lombok.RequiredArgsConstructor;
import org.apache.rocketmq.spring.annotation.RocketMQMessageListener;
import org.apache.rocketmq.spring.core.RocketMQListener;
import org.springframework.stereotype.Component;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/1/8
 */
@Component
@RequiredArgsConstructor
@RocketMQMessageListener(topic = MqTopicConstants.OPS_FOR_DATABASE, consumerGroup = MqTopicConstants.OPS_FOR_DATABASE_GROUP)
public class DataBaseTemplater implements RocketMQListener<String> {

    private final VirtualMeterDeviceService meterDeviceService;
    private final VirtualWaterQualityDeviceService waterQualityDeviceService;


    @Override
    public void onMessage(String s) {
        LambdaUpdateWrapper<VirtualDevice> updateWrapper = new LambdaUpdateWrapper<VirtualDevice>()
                .eq(VirtualDevice::getIsRunning, true)
                .set(VirtualDevice::getIsRunning, false);
        if (MqTopicConstants.CMD_STOP_ALL_METERS.equals(s)) {
            meterDeviceService.update(updateWrapper);
        } else if (MqTopicConstants.CMD_STOP_ALL_WATER_QUALITIES.equals(s)) {
            waterQualityDeviceService.update(updateWrapper);
        }
    }
}
