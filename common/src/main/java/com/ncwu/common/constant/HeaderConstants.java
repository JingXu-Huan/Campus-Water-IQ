package com.ncwu.common.constant;

/**
 * HTTP 请求头、内容类型与 JWT Claim 常量
 */
public final class HeaderConstants {

    private HeaderConstants() {
    }

    // ==================== 网关透传与代理请求头 ====================
    public static final String X_USER_ID = "X-User-Id";
    public static final String X_USER_NAME = "X-User-Name";
    public static final String X_USER_ROLE = "X-User-Role";
    public static final String X_TOTAL_COUNT = "X-Total-Count";
    public static final String X_FORWARDED_FOR = "X-Forwarded-For";
    public static final String X_REAL_IP = "X-Real-IP";

    public static final String CONTENT_TYPE = "Content-Type";
    public static final String CONTENT_DISPOSITION = "Content-Disposition";
    public static final String AUTHORIZATION = "Authorization";
    public static final String USER_AGENT = "User-Agent";
    public static final String ACCEPT = "Accept";

    public static final String BEARER_PREFIX = "Bearer ";
    public static final String APPLICATION_JSON = "application/json";
    public static final String APPLICATION_JSON_UTF8 = "application/json;charset=UTF-8";
    public static final String APPLICATION_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    public static final String UNKNOWN_IP = "unknown";

    // ==================== JWT & Spring Security ====================
    public static final String CLAIM_USER_ID = "userId";
    public static final String CLAIM_USERNAME = "username";
    public static final String CLAIM_ROLE = "role";
    public static final String ROLE_PREFIX = "ROLE_";
    public static final String DEFAULT_ROLE_NAME = "USER";
}
