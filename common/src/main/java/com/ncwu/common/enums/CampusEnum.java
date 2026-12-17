package com.ncwu.common.enums;

import lombok.Getter;

/**
 * 校区枚举
 */
@Getter
public enum CampusEnum {

    HUAYUAN(1, "HY", "花园校区"),
    LONGZIHU(2, "LH", "龙子湖校区"),
    JIANGHUAI(3, "JH", "江淮校区");

    public static final int MIN_CODE = 1;
    public static final int MAX_CODE = 3;

    private final int code;
    private final String shortCode;
    private final String displayName;

    CampusEnum(int code, String shortCode, String displayName) {
        this.code = code;
        this.shortCode = shortCode;
        this.displayName = displayName;
    }

    public static boolean isValid(Integer code) {
        return code != null && code >= MIN_CODE && code <= MAX_CODE;
    }

    public static CampusEnum fromCode(int code) {
        for (CampusEnum campus : values()) {
            if (campus.code == code) {
                return campus;
            }
        }
        return null;
    }

    public static String getNameByCode(int code) {
        CampusEnum campus = fromCode(code);
        return campus != null ? campus.displayName : JIANGHUAI.displayName;
    }

    public static String getNameByCode(String code) {
        if (String.valueOf(HUAYUAN.code).equals(code)) {
            return HUAYUAN.displayName;
        }
        if (String.valueOf(LONGZIHU.code).equals(code)) {
            return LONGZIHU.displayName;
        }
        return JIANGHUAI.displayName;
    }
}
