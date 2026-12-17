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
import com.ncwu.common.domain.bo.WaterQualityDataBo;
import com.ncwu.ingestgroup.entity.IotDeviceData;
import com.ncwu.ingestgroup.exception.DeserializationFailedException;
import com.ncwu.ingestgroup.mapper.IotDataMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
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

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/1/2
 */
@Component
@RequiredArgsConstructor
@RocketMQMessageListener(
        topic = MqTopicConstants.WATER_QUALITY_DATA,          // 主题
        consumerGroup = MqTopicConstants.WATER_QUALITY_DATA_GROUP // 消费者组
)
public class WaterQualityDataConsumer extends ServiceImpl<IotDataMapper, IotDeviceData> implements
        RocketMQListener<String>, IService<IotDeviceData> {

    private static final int DB_BATCH_SIZE = 2000;
    private static final ZoneId DEFAULT_ZONE = ZoneId.of(WaterThresholdConstants.DEFAULT_ZONE_ID);

    @Value("${influx.bucket:water}")
    private String bucket;

    @Value("${influx.org:ncwu}")
    private String org;

    @Value("${influx.token}")
    private String influxToken;

    @Value("${influx.url:http://localhost:8086}")
    private String influxUrl;

    private final ObjectMapper objectMapper;
    private final RocketMQTemplate rocketMQTemplate;

    private InfluxDBClient influxDBClient;
    private final List<IotDeviceData> buffer = new ArrayList<>(DB_BATCH_SIZE);



    @PostConstruct
    public void init() {
        //初始化influxdb客户端
        influxDBClient = InfluxDBClientFactory
                .create(influxUrl, influxToken.toCharArray());
    }

    @Override
    public void onMessage(String s) {
        WaterQualityDataBo waterQualityDataBo;
        try {
            //消息反序列化为对象
            waterQualityDataBo = objectMapper.readValue(s, WaterQualityDataBo.class);
        } catch (JsonProcessingException e) {
            throw new RuntimeException(e);
        }

        IotDeviceData iotDeviceData = new IotDeviceData();
        iotDeviceData.setDeviceType(DeviceStatus.CATEGORY_WATER_QUALITY);
        iotDeviceData.setDataPayload(s);
        iotDeviceData.setDeviceCode(waterQualityDataBo.getDeviceId());
        iotDeviceData.setCollectTime(waterQualityDataBo.getTimeStamp());

        //批量写入数据库
        synchronized (this) {
            buffer.add(iotDeviceData);
            if (buffer.size() >= DB_BATCH_SIZE) {
                WaterQualityDataConsumer waterQualityDataConsumer = (WaterQualityDataConsumer) AopContext.currentProxy();
                waterQualityDataConsumer.saveBatch(buffer);
                buffer.clear();
            }
        }
        //检查数据状态
        if (DeviceStatus.ERROR.equals(waterQualityDataBo.getStatus())) {
            ErrorDataMessageBO errorDataMessageBO = new ErrorDataMessageBO();
            errorDataMessageBO.setDeviceId(waterQualityDataBo.getDeviceId());
            errorDataMessageBO.setPayLoad(s);
            /* 序列化 errorDataMessageBO 对象 */
            String data;
            try {
                data = objectMapper.writeValueAsString(errorDataMessageBO);
            } catch (JsonProcessingException e) {
                throw new DeserializationFailedException("序列化失败");
            }
            if (data != null) {
                rocketMQTemplate.convertAndSend(MqTopicConstants.ERROR_DATA, data);
            }
            return;
        }
        //上报到 influxdb,以点协议写入
        ZonedDateTime zdt = waterQualityDataBo.getTimeStamp().atZone(DEFAULT_ZONE);
        Point point = Point.measurement(InfluxConstants.MEASUREMENT_WATER_QUALITY)
                .addTag(InfluxConstants.TAG_DEVICE_ID, waterQualityDataBo.getDeviceId())
                .addField(InfluxConstants.FIELD_PH, waterQualityDataBo.getPh())
                .addField(InfluxConstants.FIELD_CHLORINE, waterQualityDataBo.getChlorine())
                .addField(InfluxConstants.FIELD_TURBIDITY, waterQualityDataBo.getTurbidity())
                .time(zdt.toInstant(), WritePrecision.MS);
        WriteApiBlocking writeApiBlocking = influxDBClient.getWriteApiBlocking();
        writeApiBlocking.writePoint(bucket, org, point);
    }
}
