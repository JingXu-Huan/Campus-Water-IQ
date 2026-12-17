package com.ncwu.authservice.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ncwu.authservice.config.oauthconfig.GitHubOAuthProperties;
import com.ncwu.authservice.exception.GitHubOAuthException;
import com.ncwu.common.constant.HeaderConstants;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.util.retry.Retry;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * GitHub OAuth服务
 *
 * @author jingxu
 * @version 1.0.0
 * @since 2026/2/11
 */
@Data
@Slf4j
@Service
@RequiredArgsConstructor
public class GitHubOAuthService {

    private static final long RETRY_MAX_ATTEMPTS = 3L;
    private static final long RETRY_INITIAL_BACKOFF_SECONDS = 2L;
    private static final long RETRY_MAX_BACKOFF_SECONDS = 10L;
    private static final String GITHUB_USER_AGENT = "Campus-Water-IQ";
    private static final String GITHUB_ACCEPT_HEADER = "application/vnd.github.v3+json";

    private final WebClient.Builder webClientBuilder;
    private final GitHubOAuthProperties gitHubOAuthProperties;

    /**
     * 获取GitHub授权 URL
     */
    public String getAuthorizationUrl() {
        return String.format("%s?client_id=%s&redirect_uri=%s&scope=user:email",
                gitHubOAuthProperties.getAuthorizeUrl(),
                gitHubOAuthProperties.getClientId(),
                gitHubOAuthProperties.getRedirectUri());
    }

    /**
     * 通过授权码获取访问令牌
     */
    public String getAccessToken(String code) {
        WebClient webClient = webClientBuilder.build();

        MultiValueMap<String, String> requestBody = new LinkedMultiValueMap<>();
        requestBody.add("client_id", gitHubOAuthProperties.getClientId());
        requestBody.add("client_secret", gitHubOAuthProperties.getClientSecret());
        requestBody.add("code", code);
        requestBody.add("redirect_uri", gitHubOAuthProperties.getRedirectUri());

        try {
            Map<String, Object> response = webClient.post()
                    .uri(gitHubOAuthProperties.getAccessTokenUrl())
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .bodyValue(requestBody)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {
                    })
                    .retryWhen(Retry.backoff(RETRY_MAX_ATTEMPTS, Duration.ofSeconds(RETRY_INITIAL_BACKOFF_SECONDS))
                            .maxBackoff(Duration.ofSeconds(RETRY_MAX_BACKOFF_SECONDS))
                            .doBeforeRetry(retrySignal -> 
                                log.warn("GitHub API请求失败，正在进行第{}次重试", 
                                    retrySignal.totalRetries() + 1)))
                    .block();

            log.info("GitHub token response: {}", response);

            if (response != null && response.containsKey("access_token")) {
                String accessToken = (String) response.get("access_token");
                log.info("Successfully obtained access token, length: {}", accessToken != null ? accessToken.length() : 0);
                return accessToken;
            } else {
                String error = response != null ? (String) response.get("error") : "Unknown error";
                throw new GitHubOAuthException("Failed to get access token: " + error);
            }
        } catch (Exception e) {
            log.error("Failed to get GitHub access token", e);
            throw new GitHubOAuthException("Failed to get access token: " + e.getMessage());
        }
    }

    /**
     * 获取GitHub用户信息
     */
    public GitHubUserInfo getUserInfo(String accessToken) {
        try {
            // 使用 exchangeToMono 获取更详细的响应信息
            String userInfoResponse = webClientBuilder.build()
                    .get()
                    .uri(gitHubOAuthProperties.getUserInfoUrl())
                    .header(HeaderConstants.AUTHORIZATION, HeaderConstants.BEARER_PREFIX + accessToken)
                    .header(HeaderConstants.USER_AGENT, GITHUB_USER_AGENT)
                    .header(HeaderConstants.ACCEPT, GITHUB_ACCEPT_HEADER)
                    .retrieve()
                    .bodyToMono(String.class)
                    .block();
            
            log.debug("Raw user info response: {}", userInfoResponse);
            
            // 解析JSON响应
            ObjectMapper mapper = new ObjectMapper();
            Map<String, Object> userInfo = mapper.readValue(userInfoResponse,
                    new TypeReference<>() {
                    });

            // 获取用户邮箱信息
            String emailInfoResponse = webClientBuilder.build()
                    .get()
                    .uri(gitHubOAuthProperties.getUserEmailUrl())
                    .header(HeaderConstants.AUTHORIZATION, HeaderConstants.BEARER_PREFIX + accessToken)
                    .header(HeaderConstants.USER_AGENT, GITHUB_USER_AGENT)
                    .header(HeaderConstants.ACCEPT, GITHUB_ACCEPT_HEADER)
                    .retrieve()
                    .bodyToMono(String.class)
                    .block();
            
            log.debug("Raw email info response: {}", emailInfoResponse);
            
            List<Map<String, Object>> emailInfo = mapper.readValue(emailInfoResponse,
                    new TypeReference<>() {
                    });

            if (userInfo != null) {
                GitHubUserInfo result = new GitHubUserInfo();
                result.setId(((Number) userInfo.get("id")).longValue());
                result.setLogin((String) userInfo.get("login"));
                result.setName((String) userInfo.get("name"));
                result.setAvatarUrl((String) userInfo.get("avatar_url"));
                result.setBio((String) userInfo.get("bio"));
                result.setLocation((String) userInfo.get("location"));
                result.setCompany((String) userInfo.get("company"));

                // 获取主邮箱
                if (emailInfo != null && !emailInfo.isEmpty()) {
                    emailInfo.stream()
                            .filter(email ->
                                    Boolean.TRUE.equals(email.get("primary")))
                            .findFirst()
                            .ifPresent(email ->
                                    result.setEmail((String) email.get("email")));
                }
                return result;
            } else {
                throw new GitHubOAuthException("Failed to get user info");
            }
        } catch (Exception e) {
            log.error("Failed to get GitHub user info", e);
            throw new GitHubOAuthException("Failed to get user info: " + e.getMessage());
        }
    }

    /**
     * GitHub用户信息
     */
    @Data
    public static class GitHubUserInfo {
        // Getters and Setters
        private Long id;
        private String login;
        private String name;
        private String email;
        private String avatarUrl;
        private String bio;
        private String location;
        private String company;

    }
}
