package com.ncwu.authservice.strategy;


import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.ncwu.authservice.domain.DTO.SignUpRequest;
import com.ncwu.authservice.domain.VO.SignUpResult;
import com.ncwu.authservice.domain.entity.User;
import com.ncwu.authservice.domain.enums.SignUpType;
import com.ncwu.authservice.factory.signup.SignUpStrategy;
import com.ncwu.authservice.mapper.UserMapper;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.constant.RegexConstants;
import com.ncwu.common.enums.UserRoleEnum;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RBloomFilter;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.regex.Pattern;

import static com.ncwu.authservice.util.Utils.genUid;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/2/19
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EmailCodeSignUpStrategy implements SignUpStrategy {

    private final List<RBloomFilter<String>> bloomFilters;
    private RBloomFilter<String> passwordBloomFilter;
    private RBloomFilter<String> emailBloomFilter;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    
    @PostConstruct
    void init() {
        passwordBloomFilter = bloomFilters.getLast();
        emailBloomFilter = bloomFilters.getFirst();
    }
    //邮箱正则表达式
    private static final Pattern EMAIL_PATTERN = Pattern.compile(RegexConstants.EMAIL_REGEX);

    private final StringRedisTemplate redisTemplate;
    private final UserMapper userMapper;

    @Override
    public SignUpType getType() {
        return SignUpType.MAIL_AND_CODE;
    }

    @Override
    public SignUpResult signUp(SignUpRequest signUpRequest) {
        //根据邮箱注册
        String toEmail = signUpRequest.getIdentifier();
        if (!isValidEmail(toEmail)) {
            return new SignUpResult(false, "", "", "");
        }
        String code = signUpRequest.getCredential();
        String validCode = redisTemplate.opsForValue().get(RedisKeyConstants.VERIFY_EMAIL_CODE_PREFIX + toEmail);
        if (!code.equals(validCode)) {
            return new SignUpResult(false, "", "", "验证码错误");
        }
        //查询用户是否已经存在
        User user = userMapper.selectOne(new LambdaQueryWrapper<User>().eq(User::getEmail, toEmail));
        if (user != null) {
            return new SignUpResult(false, "", "", user.getNickName() + "已经注册，可以直接登录");
        }
        // 处理角色：前端传入的 role 应该是 1(普通用户) / 2(运维) / 3(管理员)
        int role = signUpRequest.getRole();
        if (!UserRoleEnum.isValidRole(role)) {
            role = UserRoleEnum.CODE_USER;
        }
        String uid = genUid(UserRoleEnum.CODE_USER);
        String nickname = signUpRequest.getNickname();
        // 使用 BCrypt 加密密码
        String pwd = passwordEncoder.encode(signUpRequest.getPwd());
        User userEntity = new User();
        userEntity.setEmail(toEmail);
        userEntity.setNickName(nickname);
        userEntity.setPassword(pwd);
        userEntity.setUid(uid);
        userEntity.setUserType(role);
        userMapper.insert(userEntity);
        passwordBloomFilter.add(uid);
        emailBloomFilter.add(toEmail);
        return new SignUpResult(true, uid, nickname, "注册成功，请登录");
    }

    private boolean isValidEmail(String email) {
        if (email == null || email.isEmpty()) {
            return false;
        }
        return EMAIL_PATTERN.matcher(email).matches();
    }
}
