package com.ncwu.predictionservice.config;


import com.ncwu.predictionservice.agent.WaterAgent;
import com.ncwu.predictionservice.functionCalling.IotDeviceTools;
import com.ncwu.predictionservice.functionCalling.OtherTools;
import com.ncwu.predictionservice.functionCalling.RepairTools;
import com.ncwu.predictionservice.functionCalling.WaterQueryTools;
import dev.langchain4j.community.model.zhipu.ZhipuAiChatModel;
import dev.langchain4j.model.chat.ChatLanguageModel;
import dev.langchain4j.service.AiServices;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;

/**
 * @author jingxu
 * @version 1.0.0
 * @since 2026/3/5
 */
@Configuration
@RequiredArgsConstructor
public class ModelConfig {
    private static final String ENV_API_KEY = "API_KEY";
    private static final long MODEL_TIMEOUT_SECONDS = 60L;

    @Value("${ai.zhipu.model:glm-4-plus}")
    private String modelName;

    String key = System.getenv(ENV_API_KEY);

    private final WaterQueryTools waterQueryTools;
    private final IotDeviceTools iotDeviceTools;
    private final RepairTools repairTools;
    private final OtherTools otherTools;

    @Bean
    public ChatLanguageModel initModel() {
        Duration timeout = Duration.ofSeconds(MODEL_TIMEOUT_SECONDS);
        return ZhipuAiChatModel
                .builder()
                .apiKey(key)
                .model(modelName)
                .callTimeout(timeout)
                .connectTimeout(timeout)
                .writeTimeout(timeout)
                .readTimeout(timeout)
                .build();
    }

    @Bean
    public WaterAgent waterAgent(ChatLanguageModel chatLanguageModel) {
        return AiServices.builder(WaterAgent.class)
                .chatLanguageModel(chatLanguageModel)
                .tools(waterQueryTools,iotDeviceTools,repairTools,otherTools)   // ← Tools在这里注册
                .build();
    }
}
