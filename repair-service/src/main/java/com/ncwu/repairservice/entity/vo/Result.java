package com.ncwu.repairservice.entity.vo;

import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
public class Result {
    private static final int CODE_OK = 1;
    private static final int CODE_FAIL = 0;
    private static final String DEFAULT_OK_MSG = "ok";

    private Integer ok;
    private String msg;

    private Result(Integer ok, String msg) {
        this.ok = ok;
        this.msg = msg;
    }

    public static Result ok() {
        return new Result(CODE_OK, DEFAULT_OK_MSG);
    }

    public static Result fail(String msg) {
        return new Result(CODE_FAIL, msg);
    }
}