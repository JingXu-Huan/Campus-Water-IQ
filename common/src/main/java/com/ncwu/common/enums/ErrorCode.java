package com.ncwu.common.enums;


/**
 * @author jingxu
 * @version 1.0.0
 * @since 2025/12/27
 */
public enum ErrorCode {
    // 关于参数失败的,均以A开头
    PARAM_VALIDATION_ERROR("A0400", "参数校验失败"),
    BAD_REQUEST("400", "请求参数无效"),
    NOT_FOUND("404", "资源不存在"),
    VALIDATION_ERROR("VALIDATION_ERROR", "参数校验失败"),
    JSON_FORMAT_ERROR("JSON_FORMAT_ERROR", "JSON格式错误"),
    DEVICE_ERROR("B0001", "业务异常"),
    DEVICE_INIT_ERROR("B0001", "请先执行 init 进行设备初始化"),
    DEVICE_ALREADY_INIT_ERROR("B0011", "设备已经初始化，可以开始运行"),
    DEVICE_CANT_RESET_ERROR("B0111", "设备正在运行，请先停止"),
    DEVICE_DEVICE_RUNNING_NOW_ERROR("B0002", "模拟器已在运行中"),
    DATA_QUERY_PARAM_ERROR("Data_1000", "数据查询参数异常"),
    DATA_NOT_FOUND("Data_1001", "未查询到相关数据"),
    SYS_UNKNOWN_ERROR("Sys0001", "系统异常"),
    SYS_BUSINESS_ERROR("Sys0002", "业务异常"),
    SYSTEM_ERROR("S0500", "系统异常"),
    QUERY_FAILED_ERROR("Q0500", "查询数据失败，请重试"),
    DESERIALIZATION_ERROR("D0500", "反序列化失败"),
    GET_HEALTHY_SCORE_ERROR("Q0500", "获取设备健康度失败"),
    UNKNOWN("S5000", "系统未知错误");

    private final String code;
    private final String defaultMessage;

    ErrorCode(String code, String defaultMessage) {
        this.code = code;
        this.defaultMessage = defaultMessage;
    }

    public String code() {
        return code;
    }

    public String message() {
        return defaultMessage;
    }
}
