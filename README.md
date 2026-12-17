<p align="left">
  <img src="frontend/public/logo.svg" alt="Campus-Water-IQ Logo" width="320" />
</p>

# Campus-Water-IQ —— 校园水务数字孪生与智能分析平台

> 基于 **Java 21 + Spring Cloud Alibaba + Dubbo** 微服务架构与 **React 18 + TypeScript** 前后端分离架构构建的智慧校园用水监测、数字孪生、AI 预测与告警运维一体化平台。

---

## 一、项目背景与建设目标

随着高校校园规模的不断扩大，用水设施分布广、类型多，传统人工抄表和事后处理方式已无法满足精细化管理需求。校园用水过程中普遍存在以下问题：

- 用水数据获取滞后，无法实时掌握水量与水质情况
- 漏水、爆管等异常无法及时发现，造成水资源浪费
- 缺乏对历史数据的系统分析，难以支撑节水决策
- 告警与维修流程割裂，缺乏闭环运维机制

### 建设目标

本项目融合 **IoT 设备接入、数字孪生建模、时序数据分析、规则+AI 双重异常检测、AI 趋势预测与闭环运维管理** 技术，实现：

- 用水数据的实时采集、清洗与统一时序存储
- 校园用水行为分析与异常智能识别
- 告警分级通知与维修工单闭环管理
- 多角色实时可视化展示，为高校节水管理与运维决策提供数据支撑

---

## 二、总体技术架构

### 架构风格

- **微服务架构**：基于 `Spring Boot 3.3.5`、`Spring Cloud 2023.0.3`、`Spring Cloud Alibaba 2022.0.0.0` 与 `Apache Dubbo 3.3.6`
- **服务解耦**：按业务职责拆分为网关、认证、设备接入、时序数据服务、AI 预测、告警通知与维修工单等独立模块
- **前后端分离**：基于 `React 18` + `TypeScript` + `Vite` + `Ant Design` + `Recharts` 构建

### 数据流与系统架构

```text
IoT 设备 / 模拟设备 (VirtualDevice 数字孪生)
        ↓  Netty + WebSocket 长连接
IoT-device（设备接入、AOP 边缘校验与数据清洗）
        ↓  Redis 缓存 + RocketMQ 异步解耦
IoT-service/ingest-group（MQ 消费与 InfluxDB 时序写入）
        ↓
IoT-service/service（时序数据查询 / Dubbo RPC / REST API）
        ↓
 ┌──────────────────┬──────────────────┐
 ↓                  ↓                  ↓
prediction-service  warning-service    water-gateway + frontend
(AI 预测与节水建议)  (告警分级与多渠道通知) (统一网关鉴权与前端可视化)
                    ↓
               repair-service
             (维修工单闭环管理)
```

### 技术栈总览

| 层级 | 技术选型 |
|------|----------|
| 后端基础 | Java 21、Spring Boot 3.3.5、Spring Cloud 2023.0.3、Spring Cloud Alibaba |
| 服务通信与注册 | Nacos（注册/配置中心）、Apache Dubbo 3.3.6（RPC）、Spring Cloud Gateway |
| 数据存储与同步 | MySQL（关系型业务数据）、InfluxDB 6.6（时序数据）、Canal（数据同步） |
| 缓存与中间件 | Redis + Redisson 分布式锁、Caffeine 本地缓存、Apache RocketMQ |
| 物联网与 AI | Netty + WebSocket、LangChain4j（调用 GLM / Ollama 大模型） |
| 持久层与工具 | MyBatis-Plus、Druid、Hutool、Knife4j（API 文档）、Lombok |
| 前端技术 | React 18、TypeScript 5.6、Vite 6、Ant Design 6、Recharts、Tailwind CSS、Zustand |

---

## 三、项目模块划分

| 模块名 | 职责定位 | 核心技术/端口 |
|--------|----------|---------------|
| `common` | 公共实体类、常量定义、统一响应封装、公共工具与 Dubbo 接口定义 | Maven 公共依赖模块 |
| `water-gateway` | 统一 API 网关，负责请求路由转发、统一鉴权与跨域处理 | Spring Cloud Gateway |
| `auth-service` | 用户认证与权限中心，支持邮箱/微信/QQ/GitHub 多登录策略及 JWT 令牌管理 | 策略工厂模式、JWT |
| `IoT-device` | 模拟设备接入服务，维护设备数字孪生模型并执行边缘数据校验与清洗 | Netty + WebSocket、AOP、Dubbo (50052) |
| `IoT-service` | 分为 `ingest-group`（MQ 消费写入 InfluxDB）与 `service`（业务查询与分析） | InfluxDB、Dubbo (20881)、REST (18016) |
| `prediction-service` | AI 用水趋势预测、复杂异常辅助识别与节水优化建议生成 | LangChain4j、GLM / Ollama |
| `warning-service` | 接收异常事件，执行告警分级、窗口压缩及多渠道通知（邮件/短信/站内等） | RocketMQ、JavaMail |
| `repair-service` | 维修工单全生命周期管理（派单、接单、处理、验收闭环） | Spring Boot、MyBatis-Plus |
| `frontend` | 校园水务数字孪生与智能分析可视化前端应用 | React 18、Vite、Ant Design、Recharts |

---

## 四、核心功能与创新设计

### 1. 设备接入与数字孪生（`IoT-device`）

- **设备数字孪生模型**：通过 `VirtualDevice` 实体在系统层实时映射物理设备运行状态（瞬时流量、累计用水量、水质指标、在线/离线状态）。
- **高并发长连接与边缘校验**：基于 `Netty + WebSocket` 承载设备长连接；利用 `Spring AOP` 在接入层完成数据合法性校验、耗时统计与异常标记，经 `Redis` 缓存后投递至 `RocketMQ`。

### 2. 时序数据服务与多维分析（`IoT-service`）

- **写入与查询解耦**：`ingest-group` 专注异步消费 MQ 消息并批量写入 `InfluxDB`，`service` 对外暴露 `Dubbo RPC` 与 `REST API`。
- **多维度水务指标**：支持瞬时流量、累计用水量、高峰时段、夜间异常用水、区域用水占比、设备健康度及水质合格率等指标分析。

### 3. 规则引擎 + AI 双重异常检测与预测（`prediction-service`）

- **双重检测机制**：结合阈值规则引擎的实时性与 AI 模型的模式识别能力，协同识别漏水、停水、爆管及突发高流量等异常。
- **智能预测与节水建议**：基于 `LangChain4j` 对接大语言模型，结合历史用水行为画像（宿舍区、教学楼、实验室等场景）预测未来用水趋势并生成节水建议。

### 4. 告警闭环与工单联动（`warning-service` & `repair-service`）

- **告警分级与防风暴**：按异常严重程度自动分级并压缩重复告警，支持多渠道通知。
- **全生命周期闭环**：实现“异常触发 → 告警通知 → 确认派单 → 维修处理 → 验收解决”的完整闭环管理。

### 5. 统一认证与多角色可视化（`water-gateway`、`auth-service`、`frontend`）

- **策略模式认证体系**：`auth-service` 采用登录/注册策略工厂支持多种登录方式，配合 `water-gateway` 完成统一鉴权路由。
- **可视化监控平台**：基于 `React + Ant Design + Recharts` 提供实时监测、趋势图表、告警中心与工单管理界面。

---

## 五、基础设施与端口说明

| 组件 | 默认端口 | 用途 |
|------|----------|------|
| Nacos | `8848` | 服务注册与配置中心（可通过 `NACOS_SERVER_ADDR`、`NACOS_NAMESPACE` 覆盖） |
| InfluxDB | `8086` | 设备时序数据存储 |
| MySQL | `3306` | 用户、设备台账、告警、工单等关系型数据 |
| Redis | `6379` / `36379` | 热点缓存、设备状态缓存与分布式锁 |
| Canal | `11111` | MySQL 增量数据同步 |
| RocketMQ | `9876` | 异步消息队列（设备数据流与告警事件解耦） |

---

## 六、快速开始

### 1. 环境准备

- **JDK 21**（强制要求）
- **Maven 3.8+**
- **Node.js 18+** & npm
- **Docker / Docker Compose**（用于启动基础设施与容器化服务）

### 2. 启动基础设施

仓库根目录提供了基础设施与服务编排文件（[docker-compose.nacos.yml](docker-compose.nacos.yml)、[docker-compose.services.yml](docker-compose.services.yml)），环境变量模板可参考 [.env.example](.env.example)：

```bash
cp .env.example .env
docker compose -f docker-compose.nacos.yml up -d
```

### 3. 后端构建与运行

```bash
# 根目录全量编译打包（跳过测试）
mvn clean package -DskipTests

# 单独构建指定模块（如 IoT-device）
mvn clean package -DskipTests -pl IoT-device -am

# 运行单个微服务模块
mvn spring-boot:run -pl IoT-device
```

> **提示**：`IoT-service/ingest-group` 与 `IoT-service/service` 需配置有效的 InfluxDB Token；所有微服务默认连接本机 Nacos（`127.0.0.1:8848`）。

### 4. 前端开发与构建

```bash
cd frontend
npm install
npm run dev      # 启动本地开发服务器
npm run build    # TypeScript 类型检查与生产构建
npm run lint     # ESLint 代码检查
```

---

## 七、开源协议

本项目基于 [MIT License](LICENSE) 开源。
