package com.ncwu.common.constant;

/**
 * InfluxDB 时序库 Bucket、Measurement、Tag 及 Field 常量
 */
public final class InfluxConstants {

    private InfluxConstants() {
    }

    public static final String DEFAULT_BUCKET = "water";
    public static final String MEASUREMENT_WATER_METER = "water_meter";
    public static final String MEASUREMENT_WATER_QUALITY = "water_quality";

    public static final String TAG_DEVICE_ID = "deviceId";

    public static final String FIELD_FLOW = "flow";
    public static final String FIELD_USAGE = "usage";
    public static final String FIELD_TEM = "tem";
    public static final String FIELD_PRESSURE = "pressure";
    public static final String FIELD_PH = "ph";
    public static final String FIELD_CHLORINE = "chlorine";
    public static final String FIELD_TURBIDITY = "turbidity";

    public static final String EPOCH_START = "1970-01-01T00:00:00Z";
}
