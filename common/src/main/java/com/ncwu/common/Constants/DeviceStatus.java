package com.ncwu.common.Constants;


import lombok.Data;

/**
 * 设备运行状态、模拟模式、设备类型及告警级别常量
 *
 * @author jingxu
 * @version 1.0.0
 * @since 2025/12/23
 */
@Data
public class DeviceStatus {
    // ==================== 设备基础状态 ====================
    public static final String NORMAL = "normal";
    public static final String CLOSE = "close";
    public static final String FAILURE = "failure";
    public static final String UNKNOWN_START_ALL_DEVICE = "未知错误-全部设备启动";

    public static final String ONLINE = "online";
    public static final String OFFLINE = "offline";
    public static final String OFFLINE_EVENT_FLAG = "offLine,false";
    public static final String VALVE_CLOSED = "closed";
    public static final String ERROR = "error";
    public static final String SCRAP = "scrap";

    // ==================== 模拟运行模式 ====================
    public static final String MODE_NORMAL = "normal";
    public static final String MODE_BURST_PIPE = "burstPipe";
    public static final String MODE_LEAKING = "leaking";
    public static final String MODE_SHOWS = "shows";

    // ==================== 设备类型与编号前缀 ====================
    public static final int DEVICE_TYPE_METER = 1;
    public static final int DEVICE_TYPE_WATER_QUALITY = 2;
    public static final String DEVICE_PREFIX_METER = "1";
    public static final String DEVICE_PREFIX_WATER_QUALITY = "2";
    public static final String DEVICE_KIND_METER = "meter";
    public static final String DEVICE_KIND_SENSOR = "sensor";

    public static final String CATEGORY_METER = "METER";
    public static final String CATEGORY_WATER_METER = "WATER_METER";
    public static final String CATEGORY_WATER_QUALITY = "WATER_QUALITY";

    // ==================== 异常事件类型与级别 ====================
    public static final String EVENT_OFFLINE = "OFFLINE";
    public static final String EVENT_ABNORMAL = "ABNORMAL";
    public static final String EVENT_HIGH_FLOW = "HIGH_FLOW";
    public static final String EVENT_BURST_PIPE = "BurstPipe";

    public static final String LEVEL_WARN = "WARN";
    public static final String LEVEL_CRITICAL = "CRITICAL";

    public static final String REASON_THRESHOLD = "THRESHOLD";
    public static final String REASON_FLOW_MAX_LIMIT = "FLOW_MAX_LIMIT";
}
