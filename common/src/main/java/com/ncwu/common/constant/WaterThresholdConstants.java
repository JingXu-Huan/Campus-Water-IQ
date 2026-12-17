package com.ncwu.common.constant;

/**
 * 水务监测业务阈值与时间窗口常量
 */
public final class WaterThresholdConstants {

    private WaterThresholdConstants() {
    }

    // ==================== 流量与水质阈值 ====================
    public static final double HIGH_FLOW_THRESHOLD = 0.5;
    public static final double TURBIDITY_MAX = 1.0;
    public static final double PH_MIN = 6.5;
    public static final double PH_MAX = 8.5;
    public static final double CHLORINE_MIN = 0.05;
    public static final double CHLORINE_MAX = 0.85;
    public static final int WATER_QUALITY_FAIL_SCORE = 60;

    // ==================== 夜间异常检测 ====================
    public static final int NIGHT_START_HOUR = 22;
    public static final int NIGHT_EVENT_START_HOUR = 23;
    public static final int NIGHT_EVENT_END_HOUR = 5;
    public static final double NIGHT_ABNORMAL_USAGE_THRESHOLD = 1000.0;

    // ==================== 设备健康度计算 ====================
    public static final double HEALTH_SCORE_BASE = 100.0;
    public static final double HEALTH_OFFLINE_WEIGHT = 40.0;
    public static final double HEALTH_ABNORMAL_WEIGHT = 12.0;
    public static final double HEALTH_ABNORMAL_RATE_CAP = 5.0;

    // ==================== 模拟设备规模与时区 ====================
    public static final int MAX_SIM_DEVICE_COUNT = 100_000;
    public static final String DEFAULT_ZONE_ID = "Asia/Shanghai";
}
