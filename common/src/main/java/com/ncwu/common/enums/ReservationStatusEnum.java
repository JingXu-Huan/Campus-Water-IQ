package com.ncwu.common.enums;

import lombok.Getter;

/**
 * 维修工单状态枚举及常量
 */
@Getter
public enum ReservationStatusEnum {

    DRAFT("DRAFT"),
    CONFIRMED("CONFIRMED"),
    PROCESSING("PROCESSING"),
    DONE("DONE"),
    CANCELLED("CANCELLED");

    public static final String STATUS_DRAFT = "DRAFT";
    public static final String STATUS_CONFIRMED = "CONFIRMED";
    public static final String STATUS_PROCESSING = "PROCESSING";
    public static final String STATUS_DONE = "DONE";
    public static final String STATUS_CANCELLED = "CANCELLED";

    public static final int SEVERITY_MIN = 1;
    public static final int SEVERITY_MAX = 4;

    private final String code;

    ReservationStatusEnum(String code) {
        this.code = code;
    }
}
