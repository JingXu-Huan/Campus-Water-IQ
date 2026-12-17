package com.ncwu.iotdevice.AOP.Aspects;


import com.ncwu.common.Constants.DeviceStatus;
import com.ncwu.iotdevice.AOP.annotation.NotCredible;
import com.ncwu.iotdevice.config.ServerConfig;
import com.ncwu.iotdevice.domain.Bo.MeterDataBo;
import lombok.RequiredArgsConstructor;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.util.concurrent.ThreadLocalRandom;

import static com.ncwu.iotdevice.utils.Utils.keep3;

/**
 * 一定概率的将数据置为不可信
 *
 * @author jingxu
 * @version 1.0.0
 * @since 2026/1/2
 */
@Aspect
@Component
@RequiredArgsConstructor
public class NotCredibleData {

    private static final double FLOW_CORRUPT_PROBABILITY = 0.4;
    private static final double TEMP_CORRUPT_PROBABILITY = 0.8;
    private static final double FLOW_MULTIPLIER_MIN = 3.0;
    private static final double FLOW_MULTIPLIER_MAX = 5.0;
    private static final double OTHER_MULTIPLIER_MIN = 2.0;
    private static final double OTHER_MULTIPLIER_MAX = 4.0;

    private final ServerConfig serverConfig;

    @Order(3)
    @Around("@annotation(notCredible)")
    public Object makeDataNotCredible(ProceedingJoinPoint pjp, NotCredible notCredible) throws Throwable {
        double pnotCredible = serverConfig.getPnotCredible();
        double v = Math.random();
        //事件发生
        if (v <= pnotCredible) {

            return pjp.proceed(new MeterDataBo[]{dataNotCredibleProcessor(pjp)});
        } else {
            return pjp.proceed();
        }
    }

    /**
     * 污染原来的数据
     */
    public MeterDataBo dataNotCredibleProcessor(ProceedingJoinPoint pjp) {
        MeterDataBo dataBo = (MeterDataBo) pjp.getArgs()[0];
        double p = ThreadLocalRandom.current().nextDouble(1);
        if (p <= FLOW_CORRUPT_PROBABILITY) {
            dataBo.setFlow(keep3(dataBo.getFlow() * ThreadLocalRandom.current().nextDouble(FLOW_MULTIPLIER_MIN, FLOW_MULTIPLIER_MAX)));
        } else if (p <= TEMP_CORRUPT_PROBABILITY) {
            dataBo.setWaterTem(keep3(dataBo.getWaterTem() * ThreadLocalRandom.current().nextDouble(OTHER_MULTIPLIER_MIN, OTHER_MULTIPLIER_MAX)));
        } else {
            dataBo.setPressure(keep3(dataBo.getPressure() * ThreadLocalRandom.current().nextDouble(OTHER_MULTIPLIER_MIN, OTHER_MULTIPLIER_MAX)));
        }
        //模拟边缘设备计算
        dataBo.setStatus(DeviceStatus.ERROR);
        return dataBo;
    }
}
