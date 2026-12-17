package com.ncwu.common.enums;

import lombok.Getter;

/**
 * 用户角色与账号状态枚举
 */
@Getter
public enum UserRoleEnum {

    USER(1, "普通用户", "user_"),
    MAINTAINER(2, "运维人员", "maintain"),
    ADMIN(3, "管理员", "root");

    public static final int CODE_USER = 1;
    public static final int CODE_MAINTAINER = 2;
    public static final int CODE_ADMIN = 3;

    public static final int STATUS_ACTIVE = 1;

    private final int code;
    private final String displayName;
    private final String uidPrefix;

    UserRoleEnum(int code, String displayName, String uidPrefix) {
        this.code = code;
        this.displayName = displayName;
        this.uidPrefix = uidPrefix;
    }

    public static boolean isValidRole(int code) {
        return code >= CODE_USER && code <= CODE_ADMIN;
    }

    public static UserRoleEnum fromCode(int code) {
        for (UserRoleEnum role : values()) {
            if (role.code == code) {
                return role;
            }
        }
        return USER;
    }
}
