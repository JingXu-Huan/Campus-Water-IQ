package com.ncwu.common.constant;

/**
 * 公共正则表达式常量
 */
public final class RegexConstants {

    private RegexConstants() {
    }

    /**
     * 设备编号严格校验正则：类型(1/2) + 校区(1-3) + 楼栋(01-99) + 楼层(01-99) + 房间(001-999)
     */
    public static final String DEVICE_ID_REGEX =
            "^[12][1-3](0[1-9]|[1-9][0-9])(0[1-9]|[1-9][0-9])(00[1-9]|0[1-9][0-9]|[1-9][0-9]{2})$";

    /**
     * 设备编号基础格式校验正则
     */
    public static final String DEVICE_ID_SIMPLE_REGEX = "^[1-2][1-3][0-9]{2}[0-9]{2}[0-9]{3}$";

    /**
     * 邮箱格式校验正则
     */
    public static final String EMAIL_REGEX = "^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$";

    /**
     * 中国大陆手机号校验正则
     */
    public static final String CHINA_MAINLAND_PHONE_REGEX = "^1[3-9]\\d{9}$";

    /**
     * 维修工单全状态校验正则
     */
    public static final String RESERVATION_STATUS_ALL_REGEX = "DRAFT|CONFIRMED|PROCESSING|DONE|CANCELLED";

    /**
     * 用户可操作的维修工单状态校验正则
     */
    public static final String RESERVATION_STATUS_USER_REGEX = "DRAFT|CONFIRMED|CANCELLED";
}
