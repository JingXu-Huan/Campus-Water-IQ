package com.ncwu.ingestgroup.consumer;

import com.baomidou.mybatisplus.extension.service.IService;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.influxdb.client.InfluxDBClient;
import com.influxdb.client.InfluxDBClientFactory;
import com.influxdb.client.WriteApiBlocking;
import com.influxdb.client.domain.WritePrecision;
import com.influxdb.client.write.Point;
import com.ncwu.common.Constants.DeviceStatus;
import com.ncwu.common.constant.InfluxConstants;
import com.ncwu.common.constant.MqTopicConstants;
import com.ncwu.common.constant.WaterThresholdConstants;
import com.ncwu.common.domain.bo.ErrorDataMessageBO;
import com.ncwu.common.domain.bo.MeterDataBo;
import com.ncwu.ingestgroup.entity.IotDeviceData;
import com.ncwu.ingestgroup.exception.DeserializationFailedException;
import com.ncwu.ingestgroup.mapper.IotDataMapper;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.rocketmq.spring.annotation.RocketMQMessageListener;
import org.apache.rocketmq.spring.core.RocketMQListener;
import org.apache.rocketmq.spring.core.RocketMQTemplate;
import org.springframework.aop.framework.AopContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/1/2
 */
@Slf4j
@Component
@RequiredArgsConstructor
@RocketMQMessageListener(topic = MqTopicConstants.METER_DATA, consumerGroup = MqTopicConstants.METER_DATA_GROUP)
public class MeterDataConsumer extends ServiceImpl<IotDataMapper, IotDeviceData> implements
        RocketMQListener<String>, IService<IotDeviceData> {

    private static final int DB_BATCH_SIZE = 2000;
    private static final int POINTS_INITIAL_CAPACITY = 5000;
    private static final int INFLUX_WRITE_BATCH_SIZE = 400;
    private static final long FLUSH_INTERVAL_SECONDS = 5L;
    private static final ZoneId DEFAULT_ZONE = ZoneId.of(WaterThresholdConstants.DEFAULT_ZONE_ID);

    @Value("${influx.token}")
    private String influxToken;

    @Value("${influx.url:http://localhost:8086}")
    private String influxUrl;

    @Value("${influx.org:ncwu}")
    private String influxOrg;

    @Value("${influx.bucket:water}")
    private String influxBucket;
    private final RocketMQTemplate rocketMQTemplate;
    private final ObjectMapper objectMapper;

    private final List<IotDeviceData> buffer = new ArrayList<>(DB_BATCH_SIZE);
    private InfluxDBClient influxDBClient;
    private WriteApiBlocking writeApi;

    private final List<Point> points = new ArrayList<>(POINTS_INITIAL_CAPACITY);
    private final Object lock1 = new Object();
    private final Object lock2 = new Object();

    @PostConstruct
    public void init() {
        influxDBClient = InfluxDBClientFactory
                .create(influxUrl, influxToken.toCharArray(), influxOrg, influxBucket);
        writeApi = influxDBClient.getWriteApiBlocking();
        startFlushRemainingData();
    }

    /**
     * 守护线程，每5s跑一次任务
     */
    private void startFlushRemainingData() {
        try (ScheduledExecutorService executorService = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread thread = new Thread(r, "reportDataThread");
            thread.setDaemon(true);
            return thread;
        })) {
            executorService.scheduleAtFixedRate(() -> {
                if (!points.isEmpty()) {
                    writeApi.writePoints(points);
                }
            }, FLUSH_INTERVAL_SECONDS, FLUSH_INTERVAL_SECONDS, TimeUnit.SECONDS);
        }
    }

    @PreDestroy
    public void flushRemainingData() {
        writeApi.writePoints(points);
        points.clear();
    }

    @Override
    public void onMessage(String s) {
        MeterDataBo meterDataBo;
        try {
            meterDataBo = objectMapper.readValue(s, MeterDataBo.class);
        } catch (JsonProcessingException e) {
            log.error("反序列化失败");
            throw new DeserializationFailedException("反序列化失败");
        }

        IotDeviceData iotDeviceData = new IotDeviceData();
        iotDeviceData.setDataPayload(s);
        iotDeviceData.setDeviceCode(meterDataBo.getDeviceId());
        iotDeviceData.setCollectTime(meterDataBo.getTimeStamp());
        iotDeviceData.setDeviceType(DeviceStatus.CATEGORY_WATER_METER);
        //批量保存原始数据到数据库
        synchronized (lock1) {
            buffer.add(iotDeviceData);
            if (buffer.size() >= DB_BATCH_SIZE) {
                MeterDataConsumer meterDataConsumer = (MeterDataConsumer) AopContext.currentProxy();
                meterDataConsumer.saveBatch(buffer);
                buffer.clear();
            }
        }
        //检查数据状态
        if (DeviceStatus.ERROR.equals(meterDataBo.getStatus())) {
            generateAndSendErrorBO(s, meterDataBo);
            //异常数据不送时序数据库
            return;
        } else if (DeviceStatus.MODE_BURST_PIPE.equals(meterDataBo.getStatus())) {
            String data;
            try {
                data = objectMapper.writeValueAsString(meterDataBo);
            } catch (JsonProcessingException e) {
                throw new DeserializationFailedException("序列化失败");
            }
            String deviceId = meterDataBo.getDeviceId();
            ErrorDataMessageBO errorDataMessageBO = new ErrorDataMessageBO();

            errorDataMessageBO.setDeviceId(deviceId);
            errorDataMessageBO.setLevel(DeviceStatus.LEVEL_CRITICAL);
            errorDataMessageBO.setErrorType(DeviceStatus.REASON_THRESHOLD);
            errorDataMessageBO.setDeviceType(DeviceStatus.CATEGORY_METER);
            errorDataMessageBO.setDesc("设备" + deviceId + "可能发生爆管事件。");
            errorDataMessageBO.setPayLoad(data);
//            errorDataMessageBO.setSuggestion("请检查管网是否有破损。");
            rocketMQTemplate.convertAndSend(MqTopicConstants.ERROR_DATA, errorDataMessageBO);
            //异常数据不送时序数据库
            return;
        }
        //正常数据：送到influxdb
        ZonedDateTime zdt = meterDataBo.getTimeStamp().atZone(DEFAULT_ZONE);
        synchronized (lock2) {
            points.add(Point
                    .measurement(InfluxConstants.MEASUREMENT_WATER_METER)
                    .addTag(InfluxConstants.TAG_DEVICE_ID, meterDataBo.getDeviceId())
                    .addField(InfluxConstants.FIELD_FLOW, meterDataBo.getFlow())
                    .addField(InfluxConstants.FIELD_USAGE, meterDataBo.getTotalUsage())
                    .addField(InfluxConstants.FIELD_TEM, meterDataBo.getWaterTem())
                    .addField(InfluxConstants.FIELD_PRESSURE, meterDataBo.getPressure())
                    .time(zdt.toInstant(), WritePrecision.MS));
            if (points.size() >= INFLUX_WRITE_BATCH_SIZE) {
                writeApi.writePoints(points);
                points.clear();
            }
        }
    }

    private void generateAndSendErrorBO(String s, MeterDataBo meterDataBo) {
        String deviceId = meterDataBo.getDeviceId();
        ErrorDataMessageBO errorDataMessageBO = new ErrorDataMessageBO();
        errorDataMessageBO.setDesc("设备" + deviceId + "数据异常");
        errorDataMessageBO.setErrorType(DeviceStatus.EVENT_ABNORMAL);
        errorDataMessageBO.setDeviceId(deviceId);
        errorDataMessageBO.setPayLoad(s);
        errorDataMessageBO.setDeviceType(DeviceStatus.CATEGORY_METER);
        errorDataMessageBO.setLevel(DeviceStatus.LEVEL_WARN);
//        errorDataMessageBO.setSuggestion("请断电重启，并且检查传感器是否正常工作。");
        rocketMQTemplate.convertAndSend(MqTopicConstants.ERROR_DATA, errorDataMessageBO);
    }

}

