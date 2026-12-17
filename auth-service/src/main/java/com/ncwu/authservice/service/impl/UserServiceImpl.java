package com.ncwu.authservice.service.impl;


import com.aliyun.oss.OSS;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.ncwu.authservice.domain.DTO.SignUpRequest;
import com.ncwu.authservice.domain.DeviceUser;
import com.ncwu.authservice.domain.VO.AuthResult;
import com.ncwu.authservice.domain.VO.SignUpResult;
import com.ncwu.authservice.domain.enums.LoginType;
import com.ncwu.authservice.domain.DTO.SignInRequest;
import com.ncwu.authservice.domain.entity.User;
import com.ncwu.authservice.domain.enums.SignUpType;
import com.ncwu.authservice.factory.login.LoginStrategy;
import com.ncwu.authservice.factory.login.LoginStrategyFactory;
import com.ncwu.authservice.factory.signup.SignUpStrategy;
import com.ncwu.authservice.factory.signup.SignUpStrategyFactory;
import com.ncwu.authservice.mapper.DeviceUserMapper;
import com.ncwu.authservice.mapper.UserMapper;
import com.ncwu.authservice.service.UserService;
import com.ncwu.common.constant.RedisKeyConstants;
import com.ncwu.common.domain.vo.Result;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/2/7
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class UserServiceImpl extends ServiceImpl<UserMapper, User> implements UserService {

    private final StringRedisTemplate redisTemplate;
    private final LoginStrategyFactory loginStrategyFactory;
    private final SignUpStrategyFactory signUpStrategyFactory;
    private final OSS OSSClient;
    private final DeviceUserMapper deviceUserMapper;

    private static final String AVATAR_PATH_PREFIX = "avatar/";

    @Value("${aliyun.oss.bucket:jingxu}")
    private String ossBucket;

    @Value("${aliyun.oss.endpoint:oss-cn-beijing.aliyuncs.com}")
    private String ossEndpoint;

    @Value("${app.user.default-avatar:https://default-avatar-url.jpg}")
    private String defaultAvatarUrl;

    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @Override
    public AuthResult signIn(SignInRequest request) {
        LoginType type = request.getType();
        LoginStrategy strategy = loginStrategyFactory.get(type);
        return strategy.login(request);
    }

    @Override
    public SignUpResult signUp(SignUpRequest request) {
        SignUpType type = request.getType();
        SignUpStrategy strategy = signUpStrategyFactory.get(type);
        return strategy.signUp(request);
    }

    @Override
    public Result<Boolean> uploadAvatar(MultipartFile file, String uid) {
        String originalFilename = file.getOriginalFilename();
        if (originalFilename != null) {
            String suffix = originalFilename.substring(originalFilename.lastIndexOf("."));
            String fileName = AVATAR_PATH_PREFIX + UUID.randomUUID() + suffix;
            try {
                InputStream inputStream = file.getInputStream();
                OSSClient.putObject(ossBucket, fileName, inputStream);
                String url = "https://" + ossBucket + "." + ossEndpoint + "/" + fileName;
                // 保存到数据库
                boolean update = this.lambdaUpdate().eq(User::getUid, uid).set(User::getAvatar, url).update();
                //清理缓存
                redisTemplate.delete(RedisKeyConstants.USER_INFO_PREFIX + uid);
                if (update) {
                    return Result.ok(true);
                }
            } catch (IOException e) {
                log.error("文件上传失败: {}", e.getMessage());
                return Result.fail(false);
            } catch (Exception e) {
                log.error("OSS上传失败: {}", e.getMessage());
                // 如果OSS上传失败，可以返回一个默认头像或者本地存储的路径
                boolean update = this.lambdaUpdate().eq(User::getUid, uid).set(User::getAvatar, defaultAvatarUrl).update();
                if (update) {
                    return Result.ok(true);
                }
                return Result.fail(false);
            }
        }
        return Result.fail(false);
    }

    @Override
    public Result<String> getAvatar(String uid) {
        String avatar = this.lambdaQuery().eq(User::getUid, uid).select(User::getAvatar).one().getAvatar();
        return Result.ok(avatar);
    }

    @Override
    public Result<Boolean> changeNickName(String newName, String uid) {
        boolean update = this.lambdaUpdate().eq(User::getUid, uid).set(User::getNickName, newName).update();
        return update ? Result.ok(true) : Result.fail(false);
    }

    @Override
    public Result<Boolean> changePwd(String oldPwd, String newPwd, String uid) {
        // 使用 BCrypt 加密新密码
        String encodedPwd = passwordEncoder.encode(newPwd);
        boolean update = this.lambdaUpdate().eq(User::getUid, uid).set(User::getPassword, encodedPwd).update();
        return update ? Result.ok(true) : Result.fail(false);
    }

    @Override
    public Result<Boolean> bindingDevice(String uid, String deviceCode) {
        LambdaQueryWrapper<DeviceUser> eq = new LambdaQueryWrapper<DeviceUser>()
                .eq(DeviceUser::getUid, uid)
                .eq(DeviceUser::getDeviceCode,deviceCode);
        DeviceUser deviceUser = deviceUserMapper.selectOne(eq);
        if (deviceUser!=null){
            return Result.fail(false,"用户已绑定该设备，请不要重复绑定。");
        }
        else {
            DeviceUser newBinding = new DeviceUser();
            newBinding.setUid(uid);
            newBinding.setDeviceCode(deviceCode);
            int insert = deviceUserMapper.insert(newBinding);
            return insert > 0 ? Result.ok(true) : Result.fail(false);
        }
    }

    @Override
    public Result<Boolean> forbiddenSomeUser(String uid) {
        return null;
    }

    @Override
    public Result<Boolean> unforbiddenSomeUser(String uid) {
        return null;
    }

    @Override
    public Result<Boolean> changeRole(String uid, Integer newRole) {
        return null;
    }

    @Override
    public Result<Boolean> foundPwd(String code) {
        return null;
    }
}
