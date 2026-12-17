package com.ncwu.common.constant;

/**
 * RocketMQ Topic、消费者组及控制指令常量
 */
public final class MqTopicConstants {

    private MqTopicConstants() {
    }

    // ==================== Topics ====================
    public static final String OPS_FOR_DATABASE = "OpsForDataBase";
    public static final String INFLUXDB = "InfluxDB";
    public static final String DEVICE_ONLINE = "DeviceOnLine";
    public static final String METER_DATA = "Meter-Data";
    public static final String WATER_QUALITY_DATA = "WaterQuality-Data";
    public static final String ERROR_DATA = "ErrorData";
    public static final String ERROR_FLOW = "error-flow";
    public static final String AUTH_EMAIL_FAILED = "auth:email:failed";

    // ==================== Consumer Groups ====================
    public static final String OPS_FOR_DATABASE_GROUP = "OpsForDataBase";
    public static final String INFLUXDB_GROUP = "InfluxDBGroup";
    public static final String METER_DATA_GROUP = "Meter-Data-ConsumerGroup";
    public static final String WATER_QUALITY_DATA_GROUP = "WaterQuality-Data-ConsumerGroup";
    public static final String ERROR_DATA_GROUP = "ErrorDataGroup";

    // ==================== Control Commands ====================
    public static final String CMD_STOP_ALL_METERS = "LetAllMetersStopRunning";
    public static final String CMD_STOP_ALL_WATER_QUALITIES = "LetAllWaterQualitiesStopRunning";
    public static final String CMD_REBUILD_INFLUXDB = "rebuild";
}
