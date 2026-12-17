package com.ncwu.ingestgroup.consumer;


import com.influxdb.client.DeleteApi;
import com.influxdb.client.InfluxDBClient;
import com.influxdb.client.InfluxDBClientFactory;
import com.ncwu.common.constant.InfluxConstants;
import com.ncwu.common.constant.MqTopicConstants;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.apache.rocketmq.spring.annotation.RocketMQMessageListener;
import org.apache.rocketmq.spring.core.RocketMQListener;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/3/15
 */
@Component
@RequiredArgsConstructor
@RocketMQMessageListener(topic = MqTopicConstants.INFLUXDB, consumerGroup = MqTopicConstants.INFLUXDB_GROUP)
public class InfluxDBOps implements RocketMQListener<String> {

    @Value("${influx.token}")
    private String influxToken;

    @Value("${influx.url:http://localhost:8086}")
    private String influxUrl;

    @Value("${influx.org:ncwu}")
    private String influxOrg;

    @Value("${influx.bucket:water}")
    private String influxBucket;
    private InfluxDBClient influxDBClient;

    @PostConstruct
    public void init() {
        influxDBClient = InfluxDBClientFactory
                .create(influxUrl, influxToken.toCharArray(), influxOrg, influxBucket);
    }

    @Override
    public void onMessage(String message) {
        if (MqTopicConstants.CMD_REBUILD_INFLUXDB.equals(message)){
            clearData();
        }
    }

    private void clearData() {
        DeleteApi deleteApi = influxDBClient.getDeleteApi();
        // 删除 bucket 内所有数据（时间范围覆盖足够大）
        OffsetDateTime start = OffsetDateTime.parse(InfluxConstants.EPOCH_START);
        OffsetDateTime stop  = OffsetDateTime.now(ZoneOffset.UTC).plusHours(1);
        // 删除所有 measurement（空 predicate = 不过滤）
        deleteApi.delete(start, stop, "", influxBucket, influxOrg);
    }
}
