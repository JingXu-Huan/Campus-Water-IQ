package com.ncwu.common.constant;

/**
 * 跨微服务共享的 Redis Key、布隆过滤器及分布式锁常量
 */
public final class RedisKeyConstants {

    private RedisKeyConstants() {
    }

    // ==================== 设备与模拟平台 ====================
    public static final String DEVICE_BLOOM = "device:bloom";
    public static final String DEVICE_METER = "device:meter";
    public static final String DEVICE_SENSOR = "device:sensor";
    public static final String DEVICE_PREFIX = "device:";
    public static final String DEVICE_EDUCATION_BUILDINGS = "device:educationBuildings";
    public static final String DEVICE_EXPERIMENT_BUILDINGS = "device:experimentBuildings";
    public static final String DEVICE_DORMITORY_BUILDINGS = "device:DormitoryBuildings";
    public static final String ONLINE_MAP = "OnLineMap";
    public static final String DEVICE_OFFLINE_PREFIX = "device:OffLine:";
    public static final String CACHE_DEVICE_STATUS_PREFIX = "cache:device:status:";
    public static final String METER_CLOSED = "meter_closed";
    public static final String METER_TOTAL_USAGE = "meter:total_usage";

    public static final String SIM_MODE = "mode";
    public static final String SIM_IS_INIT = "isInit";
    public static final String SIM_METER_CHECKED = "MeterChecked";
    public static final String SIM_WATER_QUALITY_CHECKED = "WaterQualityChecked";
    public static final String SIM_TIME = "Time";
    public static final String SIM_SEASON = "Season";
    public static final String SIM_TOTAL_BUILDINGS = "TotalBuildings";
    public static final String SIM_FLOORS = "Floors";
    public static final String SIM_ROOMS = "Rooms";
    public static final String SIM_ALL_DEVICE_NUMS = "allDeviceNums";
    public static final String SIM_SCHOOL_USAGE = "SchoolUsage";

    // ==================== 认证服务 ====================
    public static final String EMAIL_BLOOM_FILTER = "Email:bloomfilter";
    public static final String PHONE_BLOOM_FILTER = "Phone:bloomfilter";
    public static final String UID_BLOOM_FILTER = "Uid:bloomfilter";
    public static final String DEVICE_BLOOM_CONFIG = "{device:bloom}:config";
    public static final String EMAIL_BLOOM_CONFIG = "{Email:bloomfilter}:config";
    public static final String PHONE_BLOOM_CONFIG = "{Phone:bloomfilter}:config";
    public static final String UID_BLOOM_CONFIG = "{Uid:bloomfilter}:config";

    public static final String RATE_LIMIT_PREFIX = "rate_limit:";
    public static final String EMAIL_LIMITER = "Email:limiter";
    public static final String PHONE_CODE_LIMITER_PREFIX = "PhoneCode:limiter:";
    public static final String VERIFY_EMAIL_CODE_PREFIX = "Verify:EmailCode:";
    public static final String VERIFY_PHONE_CODE_PREFIX = "Verify:PhoneCode:";
    public static final String USER_INFO_PREFIX = "UserInfo:";
    public static final String USER_INFO_GITHUB_PREFIX = "UserInfo:GitHub:";
    public static final String USER_INFO_WECHAT_PREFIX = "UserInfo:WeChat:";

    // ==================== 时序分析服务 ====================
    public static final String FLOW_NOW_PREFIX = "flow:now:";
    public static final String SCHOOL_USAGE_UPDATE_LOCK_PREFIX = "SchoolUsageUpdateLock:";
    public static final String WATER_TRENDS_PREFIX = "water:trends:";
    public static final String WATER_QUALITY_SCORE_PREFIX = "WaterQualityScore:";
    public static final String WATER_TURBIDITY_PREFIX = "water:turbidity:";
    public static final String WATER_PH_PREFIX = "water:ph:";
    public static final String WATER_CHLORINE_PREFIX = "water:chlorine:";
    public static final String WATER_PRESSURE_PREFIX = "water:pressure:";
    public static final String WATER_TEM_PREFIX = "water:tem:";
    public static final String SCHOOL_PREFIX = "school_";
    public static final String HISTORICAL_USAGE_LOCK_PREFIX = "historical:usage:lock:";
    public static final String SCHOOL_USAGE_KEY_PATTERN = "SchoolUsage:%d:%s:%s";
    public static final String HISTORICAL_USAGE_KEY_PATTERN = "historical:usage:%d:%s:%s";

    // ==================== AI 预测服务 ====================
    public static final String WATER_PREDICTION_USAGE_PREFIX = "WaterPredictionUsage:";
    public static final String SUGGESTION = "suggestion";
    public static final String SUGGESTIONS_LOCK = "suggestions";
    public static final String WATER_SUGGESTION = "water_suggestion";
    public static final String LOCK_PREFIX = "lock:";
    public static final String SUGGESTION_OF_DEVICE_DATA = "suggestionOfDeviceData";
    public static final String WATER_USAGE_LOCK_PREFIX = "WaterUsage:";

    // ==================== 维修工单服务 ====================
    public static final String USER_ADD_RESERVATION_PREFIX = "user:add:reservation";
    public static final String REPORT_BY_STATUS_PREFIX = "ReportByStatus:";
    public static final String USER_REPORT_BY_USERNAME_PREFIX = "UserReportByUserName:";
    public static final String DEVICE_REPORT_BY_CODE_PREFIX = "DeviceReportByDeviceCode:";
}
