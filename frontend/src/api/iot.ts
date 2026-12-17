import axios, { type AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { getAuthToken } from './client'

const getToken = getAuthToken

interface ApiResult<T = unknown> {
    code?: string
    message?: string
    msg?: string
    data?: T
    mode?: string
}

const DEVICE_SUCCESS_CODES = new Set([
    '00000',
    '0',
    '200',
    'DEV_1001',
    'DEV_1002',
    'DEV_1003',
    'DEV_1004',
    'DEV_1005',
    'MTR_4001',
])

function attachAuthToken(config: InternalAxiosRequestConfig) {
    const token = getToken()
    if (token) {
        config.headers.Authorization = `Bearer ${token}`
    }
    return config
}

function handleApiError(error: AxiosError<{ message?: string }>) {
    console.error('API Error:', error)
    const message = error.response?.data?.message || '请求失败，请稍后重试'
    return Promise.reject(new Error(message))
}

function normalizeTextOrEmptyResponse(response: AxiosResponse) {
    const data = response.data
    if (typeof data === 'string') {
        return { code: '200', message: 'success', data }
    }
    if (data === null || data === undefined || data === '') {
        return { code: '200', message: 'success', data }
    }
    return data
}

// IoT-device 服务 (楼宇配置) - 走网关 /device/**
const iotDeviceApi = axios.create({
    baseURL: '/api',
    timeout: 10000,
    headers: {
        'Content-Type': 'application/json',
    },
    withCredentials: false,
})

// IoT-service 服务 - 走网关 /Data/**
export const iotDataApi = axios.create({
    baseURL: '/api',
    timeout: 10000,
    headers: {
        'Content-Type': 'application/json',
    },
    withCredentials: false,
})

// IoT-service 服务 (实时监测) - 走网关 /Data/**
const iotMonitorApi = axios.create({
    baseURL: '/api',
    timeout: 10000,
    headers: {
        'Content-Type': 'application/json',
    },
    withCredentials: false,
})

// IoT-event 服务 (告警管理) - 走网关 /warn/**
const iotEventApi = axios.create({
    baseURL: '/api',
    timeout: 10000,
    headers: {
        'Content-Type': 'application/json',
    },
    withCredentials: false,
})

iotMonitorApi.interceptors.request.use(attachAuthToken)
iotEventApi.interceptors.request.use(attachAuthToken)
iotDeviceApi.interceptors.request.use(attachAuthToken)
iotDataApi.interceptors.request.use(attachAuthToken)

iotDeviceApi.interceptors.response.use(normalizeTextOrEmptyResponse, handleApiError)

iotDataApi.interceptors.response.use(
    (response: AxiosResponse) => {
        const data = response.data
        if (data instanceof Blob || data instanceof ArrayBuffer) {
            return response
        }
        return normalizeTextOrEmptyResponse(response)
    },
    handleApiError
)

async function executeDeviceCommand(
    request: () => Promise<unknown>,
    defaultSuccessMessage: string,
    defaultErrorMessage: string,
    options: { fallbackDataAsMessage?: boolean } = {}
): Promise<{ success: boolean; message: string }> {
    try {
        const res = (await request()) as ApiResult<string>
        const isSuccess = Boolean(res?.code && DEVICE_SUCCESS_CODES.has(res.code))
        const message =
            res?.message ||
            res?.msg ||
            (options.fallbackDataAsMessage ? res?.data : undefined) ||
            defaultSuccessMessage
        return { success: isSuccess, message }
    } catch (error) {
        console.error(defaultErrorMessage, error)
        return {
            success: false,
            message: error instanceof Error ? error.message : defaultErrorMessage,
        }
    }
}

export interface WaterUsageData {
    value: number
    timestamp?: string
}

export interface SchoolUsageParams {
    school: number
    start: string
    end: string
}

// 格式化日期为 yyyy-MM-dd HH:mm:ss
export const formatDate = (date: Date): string => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    const hours = String(date.getHours()).padStart(2, '0')
    const minutes = String(date.getMinutes()).padStart(2, '0')
    const seconds = String(date.getSeconds()).padStart(2, '0')
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

// 后端无数据时可能返回 {data: null}，不能对整个响应对象执行 Number()。
const normalizeUsage = (response: unknown, fallback = 0): number => {
    const maybeObj = response as ApiResult<unknown> | null | undefined
    const value =
        maybeObj && typeof maybeObj === 'object' && maybeObj.data !== null && maybeObj.data !== undefined
            ? maybeObj.data
            : (typeof response === 'number' || typeof response === 'string' ? response : fallback)
    const numeric = Number(value)
    return Number.isFinite(numeric) && numeric >= 0 ? numeric : fallback
}

export interface UsageResponse {
    data: number | null
    yesterday?: number
    lastMonthSameDay?: number | null
}

// 设备编码解析
export interface DeviceCodeInfo {
    deviceType: number  // A: 1=水表, 2=传感器
    campusNo: number   // B: 1=花园, 2=龙子湖, 3=江淮
    buildingNo: string // CD: 01-99
    floorNo: string    // XY: 01-99
    unitNo: string     // ZZZ: 001-999
}

// 解析设备编码
// 严格校验: ^[1-2][1-3](0[1-9]|[1-9][0-9])(0[1-9]|[1-9][0-9])(00[1-9]|0[1-9][0-9]|[1-9][0-9]{2})$
export const parseDeviceCode = (code: string): DeviceCodeInfo | null => {
    if (!code || code.length !== 9) return null
    const match = code.match(/^([1-2])([1-3])(0[1-9]|[1-9][0-9])(0[1-9]|[1-9][0-9])(00[1-9]|0[1-9][0-9]|[1-9][0-9]{2})$/)
    if (!match) return null
    return {
        deviceType: parseInt(match[1]),
        campusNo: parseInt(match[2]),
        buildingNo: match[3],
        floorNo: match[4],
        unitNo: match[5]
    }
}

// 校验设备ID格式是否合法
export const isValidDeviceCode = (code: string): boolean => {
    return parseDeviceCode(code) !== null
}

// 生成设备ID (水表 = deviceType 1)
// 格式: deviceType(1) + campus(1) + building(2) + floor(2) + unit(3) = 9位
// 校验: buildingNo 1-99, floorNo 1-99, unitNo 1-999
export const generateDeviceId = (campusNo: number, buildingNo: number, floorNo: number, unitNo: number): string => {
    // 校验参数范围
    if (campusNo < 1 || campusNo > 3) throw new Error('campusNo must be 1-3')
    if (buildingNo < 1 || buildingNo > 99) throw new Error('buildingNo must be 1-99')
    if (floorNo < 1 || floorNo > 99) throw new Error('floorNo must be 1-99')
    if (unitNo < 1 || unitNo > 999) throw new Error('unitNo must be 1-999')
    return `1${campusNo}${String(buildingNo).padStart(2, '0')}${String(floorNo).padStart(2, '0')}${String(unitNo).padStart(3, '0')}`
}

// 生成水质传感器设备ID (deviceType = 2)
// 格式: deviceType(2) + campus(1) + building(2) + floor(2) + 001 = 9位
// 校验: buildingNo 1-99, floorNo 1-99
export const generateWaterQualitySensorId = (campusNo: number, buildingNo: number, floorNo: number): string => {
    // 校验参数范围
    if (campusNo < 1 || campusNo > 3) throw new Error('campusNo must be 1-3')
    if (buildingNo < 1 || buildingNo > 99) throw new Error('buildingNo must be 1-99')
    if (floorNo < 1 || floorNo > 99) throw new Error('floorNo must be 1-99')
    return `2${campusNo}${String(buildingNo).padStart(2, '0')}${String(floorNo).padStart(2, '0')}001`
}

// 楼宇类型
export type BuildingType = 'education' | 'experiment' | 'dormitory'

// 楼宇信息
export interface BuildingInfo {
    id: string
    type: BuildingType
    name: string
    buildingNo: number
    startIndex: number
}

// 设备实时数据
export interface DeviceFlowData {
    deviceId: string
    flow: number
    pressure?: number
    temperature?: number
    timestamp?: string
    status: 'online' | 'offline'
}

// 水质传感器数据
export interface WaterQualityData {
    deviceId: string
    turbidity: number      // 浊度 NTU
    ph: number           // pH值
    chlorine: number     // 含氯量 mg/L
    temperature: number  // 温度 °C
    status: 'online' | 'offline'
    score?: number       // 水质分数
}

// 楼宇配置 VO
interface BuildingConfigResponse {
    educationStart: number
    experimentStart: number
    dormitoryStart: number
    totalBuildings: number
    floors?: number
    rooms?: number
}

// IoT-device 当前从 Nacos 加载的运行配置（只读）
export interface IotDeviceConfig {
    port: number
    meterReportFrequency: number
    meterTimeOffset: number
    waterQualityReportFrequency: number
    waterQualityReportTimeOffset: number
    p0: number
    step: number
    pmin: number
    pmax: number
    pnotCredible: number
    n: number
  wakeUpDormRate: number
}


// 获取楼宇配置（从后端获取）
export const getBuildingConfig = async (): Promise<{
    educationStart: number
    experimentStart: number
    dormitoryStart: number
    totalBuildings: number
    floors: number
    rooms: number
}> => {
    try {
        // 调用后端 API 获取真实的 Redis 配置
        const res = await iotDeviceApi.get<BuildingConfigResponse>('/device/buildingConfig')
        const data = res.data || res
        return {
            educationStart: data.educationStart || 1,
            experimentStart: data.experimentStart || 3,
            dormitoryStart: data.dormitoryStart || 4,
            totalBuildings: data.totalBuildings || 6,
            floors: data.floors || 6,
            rooms: data.rooms || 10
        }
    } catch (error) {
        console.error('获取楼宇配置失败，使用默认配置:', error)
        // 失败时返回默认配置
        return {
            educationStart: 1,
            experimentStart: 3,
            dormitoryStart: 4,
            totalBuildings: 6,
            floors: 6,
            rooms: 10
        }
    }
}

// 根据楼栋编号判断类型
export const getBuildingType = (
    buildingNo: number,
    educationStart: number,
    experimentStart: number
): BuildingType => {
    if (buildingNo <= educationStart) {
        return 'education'
    } else if (buildingNo <= experimentStart) {
        return 'experiment'
    } else {
        return 'dormitory'
    }
}

export const iotApi = {
    // 获取今日用水量
    getTodayUsage: async (school: number): Promise<UsageResponse> => {
        const today = new Date()
        const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate())
        const now = new Date()

        // 获取昨日同期数据用于对比
        const yesterday = new Date(startOfDay)
        yesterday.setDate(yesterday.getDate() - 1)
        const yesterdayStart = new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate())
        const yesterdayEnd = new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate(), 23, 59, 59)

        try {
            const [todayRes, yesterdayRes] = await Promise.all([
                iotDataApi.get<number>('/Data/schoolUsage', {
                    params: {school, start: formatDate(startOfDay), end: formatDate(now)}
                }),
                iotDataApi.get<number>('/Data/schoolUsage', {
                    params: {school, start: formatDate(yesterdayStart), end: formatDate(yesterdayEnd)}
                }).catch(() => ({data: 0}))
            ])

            return {
                data: normalizeUsage(todayRes),
                yesterday: normalizeUsage(yesterdayRes)
            }
        } catch (error) {
            console.error('获取今日用水量失败:', error)
            return {data: 0, yesterday: 0}
        }
    },

    // 获取本月用水量
    getMonthUsage: async (school: number): Promise<UsageResponse> => {
        const now = new Date()
        // 后端按 Asia/Shanghai 解析 LocalDateTime，前端统一使用本地时间边界。
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
        
        // 获取上月同期数据
        const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
        const lastMonthNow = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds())

        try {
            const [monthRes, lastMonthRes] = await Promise.all([
                iotDataApi.get<number>('/Data/schoolUsage', {
                    params: {school, start: formatDate(startOfMonth), end: formatDate(now)}
                }),
                iotDataApi.get<number>('/Data/schoolUsage', {
                    params: {school, start: formatDate(lastMonthStart), end: formatDate(lastMonthNow)}
                }).catch(() => ({data: null}))
            ])

            return {
                data: normalizeUsage(monthRes),
                lastMonthSameDay: normalizeUsage(lastMonthRes)
            }
        } catch (error) {
            console.error('获取本月用水量失败:', error)
            return {data: null, lastMonthSameDay: null}
        }
    },

    // 批量获取用水量（推荐使用）
    getWaterUsage: async (school: number): Promise<{ todayUsage: UsageResponse; monthUsage: UsageResponse }> => {
        const [todayUsage, monthUsage] = await Promise.all([
            iotApi.getTodayUsage(school),
            iotApi.getMonthUsage(school)
        ])
        return {todayUsage, monthUsage}
    },

    // 获取离线设备列表
    getOfflineDeviceList: async (school: number): Promise<string[]> => {
        try {
            const res = await iotDataApi.get<string[]>('/Data/getCampusOffLineDeviceList', {
                params: {campus: school}
            })
            return res?.data || res || []
        } catch (error) {
            console.error('获取离线设备列表失败:', error)
            return []
        }
    },

    // 获取离线率
    getOfflineRate: async (): Promise<number> => {
        try {
            const res = await iotMonitorApi.get<unknown>('/Data/getOffLineRate')
            const payload = res?.data as ApiResult<unknown> | number | string | undefined
            if (payload && typeof payload === 'object' && 'data' in payload) {
                return normalizeUsage(payload.data)
            }
            return normalizeUsage(payload)
        } catch (error) {
            console.error('获取离线率失败:', error)
            return 0
        }
    },

    // 获取某设备的最近一条水流量
    getFlowNow: async (deviceId: string): Promise<number> => {
        try {
            const res = await iotDataApi.get<number>('/Data/getFlowNow', {
                params: {deviceId}
            })
            return res?.data ?? res ?? 0
        } catch (error) {
            console.error(`获取设备流量失败 ${deviceId}:`, error)
            return 0
        }
    },

    // 批量获取设备状态
    getDeviceStatus: async (deviceIds: string[]): Promise<Record<string, boolean>> => {
        if (!deviceIds || deviceIds.length === 0) {
            return {}
        }
        try {
            const res = await iotDeviceApi.post<Record<string, string>>('/device/status'
                , {ids: deviceIds})
            const data = res?.data ?? res ?? {}
            // 解析格式: 只要是online就算在线
            const statusMap: Record<string, boolean> = {}
            for (const [deviceId, statusStr] of Object.entries(data)) {
                statusMap[deviceId] = statusStr.startsWith('online')
            }
            return statusMap
        } catch (error) {
            console.error('获取设备状态失败:', error)
            // 返回空对象，全部视为离线
            return {}
        }
    },

    // 批量获取设备流量、压力和温度
    getBatchFlow: async (deviceIds: string[]): Promise<DeviceFlowData[]> => {
        try {
            // 获取设备状态
            const statusMap = await iotApi.getDeviceStatus(deviceIds)

            const results = await Promise.allSettled(
                deviceIds.map(async (deviceId) => {
                    const isOnline = statusMap[deviceId]
                    try {
                        // 不管在线离线，都请求数据
                        const [flow, pressure, temperature] = await Promise.all([
                            iotDataApi.get<number>('/Data/getFlowNow', {
                                params: {deviceId}
                            }),
                            iotDataApi.get<number>('/Data/getPressureNow', {
                                params: {deviceId}
                            }).catch(() => ({data: 0})),
                            iotDataApi.get<number>('/Data/getTemNow', {
                                params: {deviceId}
                            }).catch(() => ({data: 0}))
                        ])
                        return {
                            deviceId,
                            flow: flow?.data ?? flow ?? 0,
                            pressure: pressure?.data ?? pressure ?? 0,
                            temperature: temperature?.data ?? temperature ?? 0,
                            status: isOnline ? 'online' as const : 'offline' as const
                        }
                    } catch {
                        return {
                            deviceId,
                            flow: 0,
                            pressure: 0,
                            temperature: 0,
                            status: 'offline' as const
                        }
                    }
                })
            )
            return results.map((r, i) => r.status === 'fulfilled' ? r.value : {
                deviceId: deviceIds[i],
                flow: 0,
                status: 'offline' as const
            })
        } catch (error) {
            console.error('批量获取设备流量失败:', error)
            return deviceIds.map(id => ({deviceId: id, flow: 0, status: 'offline' as const}))
        }
    },

    // 批量获取水质传感器数据
    getBatchWaterQuality: async (sensorIds: string[]): Promise<WaterQualityData[]> => {
        try {
            // 获取设备状态
            const statusMap = await iotApi.getDeviceStatus(sensorIds)

            const results = await Promise.allSettled(
                sensorIds.map(async (deviceId) => {
                    const isOnline = statusMap[deviceId]
                    try {
                        const [turbidity, ph, chlorine, temperature] = await Promise.all([
                            iotDataApi.get<number>('/Data/getTurbidity', {
                                params: {deviceId}
                            }).catch(() => ({data: 0})),
                            iotDataApi.get<number>('/Data/getPh', {
                                params: {deviceId}
                            }).catch(() => ({data: 0})),
                            iotDataApi.get<number>('/Data/getChlorine', {
                                params: {deviceId}
                            }).catch(() => ({data: 0})),
                            iotDataApi.get<number>('/Data/getTemNow', {
                                params: {deviceId}
                            }).catch(() => ({data: 0}))
                        ])
                        return {
                            deviceId,
                            turbidity: turbidity?.data ?? turbidity ?? 0,
                            ph: ph?.data ?? ph ?? 0,
                            chlorine: chlorine?.data ?? chlorine ?? 0,
                            temperature: temperature?.data ?? temperature ?? 0,
                            status: isOnline ? 'online' as const : 'offline' as const
                        }
                    } catch {
                        return {
                            deviceId,
                            turbidity: 0,
                            ph: 0,
                            chlorine: 0,
                            temperature: 0,
                            status: 'offline' as const
                        }
                    }
                })
            )
            return results.map((r, i) => r.status === 'fulfilled' ? r.value : {
                deviceId: sensorIds[i],
                turbidity: 0,
                ph: 0,
                chlorine: 0,
                temperature: 0,
                status: 'offline' as const
            })
        } catch (error) {
            console.error('批量获取水质数据失败:', error)
            return sensorIds.map(id => ({
                deviceId: id,
                turbidity: 0,
                ph: 0,
                chlorine: 0,
                temperature: 0,
                status: 'offline' as const
            }))
        }
    },

    // 获取水质分数（按设备ID）
    getWaterQuality: async (deviceId: string): Promise<number> => {
        try {
            const res = await iotDataApi.get<number>('/Data/getWaterQuality', {
                params: {deviceId}
            })
            const value = res?.data ?? res ?? 0
            return typeof value === 'number' ? value : Number(value) || 0
        } catch (error) {
            console.error('获取水质分数失败:', error)
            return 0
        }
    },

    // 获取某设备的环比增长率
    getAnnulus: async (deviceId: string): Promise<number> => {
        try {
            const res = await iotDataApi.get<number>('/Data/getAnnulus', {
                params: {deviceId}
            })
            return res?.data ?? res ?? 0
        } catch (error) {
            console.error(`获取环比失败 ${deviceId}:`, error)
            return 0
        }
    },

    // 获取某校区在线设备数量
    getCampusOnlineDeviceCount: async (campus: number): Promise<number> => {
        try {
            const res = await iotDataApi.get<number>('/Data/getAnCampusOnLineDeviceNums', {
                params: {campus}
            })
            return res?.data ?? res ?? 0
        } catch (error) {
            console.error('获取在线设备数量失败:', error)
            return 0
        }
    },

    // 获取设备健康评分
    getHealthyScore: async (): Promise<number> => {
        try {
            const res = await iotDataApi.get<unknown>('/Data/healthyScoreOfDevices')
            return normalizeUsage(res)
        } catch (error) {
            console.error('获取健康评分失败:', error)
            return 0
        }
    },

    // 获取水质合格率
    getQualityRate: async (): Promise<number> => {
        try {
            const res = await iotDataApi.get<unknown>('/Data/waterQualityRate')
            return normalizeUsage(res)
        } catch (error) {
            console.error('获取水质合格率失败:', error)
            return 0
        }
    },

    // ==================== 数字孪生相关API (IoT-device) ====================

    // 初始化设备
    initDevices: (params: {
        dormitoryBuildings?: number
        educationBuildings?: number
        experimentBuildings?: number
        floors?: number
        rooms?: number
    } = {}): Promise<{ success: boolean; message: string }> =>
        executeDeviceCommand(
            () => iotDeviceApi.get('/device/init', { params }),
            '初始化成功',
            '初始化失败'
        ),

    // 重置所有设备
    resetDevices: (): Promise<{ success: boolean; message: string }> =>
        executeDeviceCommand(
            () => iotDeviceApi.get('/device/destroyAll'),
            '重置成功',
            '重置失败'
        ),

    // 获取已开启设备数量
    getDeviceNums: async (): Promise<number> => {
        try {
            const res = (await iotDeviceApi.get('/device/getDevicesNum')) as ApiResult<number> | number
            return typeof res === 'number' ? res : res?.data ?? 0
        } catch (error) {
            console.error('获取设备数量失败:', error)
            return 0
        }
    },

    // 检查设备是否已初始化
    checkIsInitialized: async (): Promise<boolean> => {
        try {
            const res = (await iotDeviceApi.get('/device/isInit')) as ApiResult<boolean | string> | boolean
            if (typeof res === 'boolean') return res
            return res?.data === true || res?.data === 'true'
        } catch (error) {
            console.error('检查初始化状态失败:', error)
            return false
        }
    },

    // 获取任务运行状态
    getTaskStatus: async (): Promise<{ meterRunning: boolean; sensorRunning: boolean }> => {
        try {
            const res = (await iotDeviceApi.get('/device/taskStatus')) as
                | ApiResult<{ meterRunning?: unknown; sensorRunning?: unknown } | string>
                | { meterRunning?: unknown; sensorRunning?: unknown }
            let data: unknown = (res as ApiResult)?.data ?? res
            if (typeof data === 'string') {
                data = JSON.parse(data)
            }
            const parsed = (data ?? {}) as Record<string, unknown>
            const meterRunning =
                parsed.meterRunning === true || parsed.meterRunning === 'true' || parsed.meterRunning === 1
            const sensorRunning =
                parsed.sensorRunning === true || parsed.sensorRunning === 'true' || parsed.sensorRunning === 1
            return { meterRunning, sensorRunning }
        } catch (error) {
            console.error('获取任务状态失败:', error)
            return { meterRunning: false, sensorRunning: false }
        }
    },

    // 获取 IoT-device 当前生效的 Nacos 远端配置（只读）
    getDeviceConfig: async (): Promise<IotDeviceConfig> => {
        const res = (await iotDeviceApi.get('/device/config')) as ApiResult<Record<string, unknown>>
        const data = (res?.data ?? res) as Record<string, unknown>

        if (!data || typeof data !== 'object') {
            throw new Error('IoT-device 配置响应为空')
        }

        const toNumber = (value: unknown, name: string): number => {
            const numberValue = Number(value)
            if (!Number.isFinite(numberValue)) {
                throw new Error(`IoT-device 配置 ${name} 无效`)
            }
            return numberValue
        }

        return {
            port: toNumber(data.port, 'port'),
            meterReportFrequency: toNumber(data.meterReportFrequency, 'meterReportFrequency'),
            meterTimeOffset: toNumber(data.meterTimeOffset, 'meterTimeOffset'),
            waterQualityReportFrequency: toNumber(data.waterQualityReportFrequency, 'waterQualityReportFrequency'),
            waterQualityReportTimeOffset: toNumber(data.waterQualityReportTimeOffset, 'waterQualityReportTimeOffset'),
            p0: toNumber(data.p0, 'p0'),
            step: toNumber(data.step, 'step'),
            pmin: toNumber(data.pmin, 'pmin'),
            pmax: toNumber(data.pmax, 'pmax'),
            pnotCredible: toNumber(data.pnotCredible, 'pnotCredible'),
            n: toNumber(data.n, 'n'),
            wakeUpDormRate: toNumber(data.wakeUpDormRate, 'wakeUpDormRate'),
        }
    },

    // 开启所有水表
    startAllMeters: () =>
        executeDeviceCommand(
            () => iotDeviceApi.get('/simulator/meter/startAll'),
            '水表开启成功',
            '开启水表失败'
        ),

    // 停止所有水表上报
    stopAllMeters: () =>
        executeDeviceCommand(
            () => iotDeviceApi.get('/simulator/meter/endAll'),
            '水表停止成功',
            '停止水表失败',
            { fallbackDataAsMessage: true }
        ),

    // 开启所有水质传感器
    startAllSensors: () =>
        executeDeviceCommand(
            () => iotDeviceApi.get('/simulator/quality/startAll'),
            '传感器开启成功',
            '开启传感器失败'
        ),

    // 停止所有水质传感器
    stopAllSensors: () =>
        executeDeviceCommand(
            () => iotDeviceApi.get('/simulator/quality/stopAll'),
            '传感器停止成功',
            '停止传感器失败',
            { fallbackDataAsMessage: true }
        ),

    // 水表下线
    offlineMeters: (deviceIds: string[] = []) =>
        executeDeviceCommand(
            () => iotDeviceApi.post('/simulator/meter/offLine', { ids: deviceIds }),
            '水表下线成功',
            '水表下线失败'
        ),

    // 传感器下线
    offlineSensors: (deviceIds: string[] = []) =>
        executeDeviceCommand(
            () => iotDeviceApi.post('/simulator/quality/stopAll', { ids: deviceIds }),
            '传感器下线成功',
            '传感器下线失败'
        ),

    // 批量开启水表
    startMeters: (deviceIds: string[]) =>
        executeDeviceCommand(
            () => iotDeviceApi.post('/simulator/meter/startList', { ids: deviceIds }),
            '水表开启成功',
            '开启水表失败'
        ),

    // 批量停止水表
    stopMeters: (deviceIds: string[]) =>
        executeDeviceCommand(
            () => iotDeviceApi.post('/simulator/meter/endList', { ids: deviceIds }),
            '水表停止成功',
            '停止水表失败'
        ),

    // 批量开启传感器
    startSensors: (deviceIds: string[]) =>
        executeDeviceCommand(
            () => iotDeviceApi.post('/simulator/quality/startList', { ids: deviceIds }),
            '传感器开启成功',
            '开启传感器失败'
        ),

    // 批量停止传感器
    stopSensors: (deviceIds: string[]) =>
        executeDeviceCommand(
            () => iotDeviceApi.post('/simulator/quality/stopList', { ids: deviceIds }),
            '传感器停止成功',
            '停止传感器失败'
        ),

    // 开启所有阀门
    openAllValves: () =>
        executeDeviceCommand(
            () => iotDeviceApi.get('/simulator/meter/openAllValues'),
            '阀门开启成功',
            '开启阀门失败'
        ),

    // 关闭所有阀门
    closeAllValves: () =>
        executeDeviceCommand(
            () => iotDeviceApi.get('/simulator/meter/closeAllValues'),
            '阀门关闭成功',
            '关闭阀门失败'
        ),

    // 获取当前模拟模式
    getSimulatorMode: async (): Promise<string> => {
        try {
            const res = (await iotDeviceApi.get('/device/getMode')) as ApiResult<string>
            return res?.data || res?.mode || 'normal'
        } catch (error) {
            console.error('获取模式失败:', error)
            return 'normal'
        }
    },

    // 改变模拟模式
    changeSimulatorMode: (mode: 'normal' | 'leaking' | 'burstPipe' | 'shows') =>
        executeDeviceCommand(
            () => iotDeviceApi.get('/device/changeModel', { params: { mode } }),
            '模式切换成功',
            '切换模式失败',
            { fallbackDataAsMessage: true }
        ),

    // 获取楼宇配置
    getBuildingConfig: async (): Promise<{
        educationStart: number
        experimentStart: number
        dormitoryStart: number
        totalBuildings: number
        floors: number
        rooms: number
    }> => {
        try {
            const res = await iotDeviceApi.get('/device/buildingConfig')
            const data = res?.data || res
            return {
                educationStart: data?.educationStart || 1,
                experimentStart: data?.experimentStart || 3,
                dormitoryStart: data?.dormitoryStart || 4,
                totalBuildings: data?.totalBuildings || 6,
                floors: data?.floors || 6,
                rooms: data?.rooms || 10
            }
        } catch (error) {
            console.error('获取楼宇配置失败:', error)
            return {
                educationStart: 1,
                experimentStart: 3,
                dormitoryStart: 4,
                totalBuildings: 6,
                floors: 6,
                rooms: 10
            }
        }
    },

    // 更改模拟时间（秒，0-86400）
    changeTime: async (time: number): Promise<string> => {
        const res = await iotDeviceApi.get('/device/timeChange', {
            params: { time }
        })
        return res?.data ?? res ?? ''
    },

    // 更改模拟季节（1=春, 2=夏, 3=秋, 4=冬）
    changeSeason: async (season: number): Promise<string> => {
        const res = await iotDeviceApi.get('/device/seasonChange', {
            params: { season }
        })
        return res?.data ?? res ?? ''
    },

    // 获取三校区用水占比
    getCampusRate: async () => {
        const res = await iotDataApi.get('/Data/getCampusRate')
        return res.data
    },

    // 清除告警
    dismissWarning: async (ids: string[]) => {
        const res = await iotEventApi.delete('/iot-event/dissMissWarning', { data: ids })
        return res.data
    },

    // 清除当前校区的全部告警（页面只展示最近两条，不能只按页面列表删除）
    dismissAllWarnings: async (campus: number) => {
        const res = await iotEventApi.delete('/iot-event/dissMissAllWarnings', {
            params: { campus }
        })
        return res.data
    },

    // 获取模拟季节 (1=春, 2=夏, 3=秋, 4=冬)
    getSeason: async (): Promise<number> => {
        const res = await iotDeviceApi.get('/device/getSeason')
        return res?.data ?? 1
    },

    // 获取某校区高峰用水时段
    getHighWaterUsageTime: async (campus: number): Promise<string[]> => {
        const res = await iotDataApi.get('/Data/highWaterUsageTime', {
            params: { campus }
        })
        return res?.data ?? []
    },

    // 获取某区域在校园中的用水占比
    getUsageRateInCampus: async (region: number, campus: number): Promise<number> => {
        const res = await iotDataApi.get<unknown>('/Data/getUsageRateInCampus', {
            params: { region, campus }
        })
        return normalizeUsage(res)
    },

    // 获取用水波动指数
    getWaterSwings: async (): Promise<{
        school_1: number | null
        school_2: number | null
        school_3: number | null
    } | null> => {
        const res = await iotDataApi.get('/Data/waterSwings')
        return res?.data ?? null
    },

    // 获取某校区的夜间异常用水量
    getUnNormalUsage: async (campus: number): Promise<number> => {
        try {
            const res = await iotDataApi.post<number>('/Data/getUnNormalUsage', null, {
                params: { campus }
            })
            return res?.data ?? res ?? 0
        } catch (error) {
            console.error('获取夜间异常用水量失败:', error)
            return 0
        }
    },

    // 获取设备原始数据（用于数据报表）
    getDeviceData: async (deviceCode: string): Promise<Blob> => {
        const response = await iotDataApi.get('/Data/getDeviceData', {
            params: { deviceCode },
            responseType: 'blob',
            validateStatus: () => true // 不抛出错误，让响应正常返回
        })
        
        // 检查 HTTP 状态码
        if (response.status !== 200) {
            throw new Error(`请求失败: ${response.status}`)
        }
        
        // 检查是否是 JSON 错误响应（Content-Type 判断）
        const contentType = response.headers['content-type'] || ''
        if (contentType.includes('application/json')) {
            const text = await response.data.text()
            const data = JSON.parse(text)
            throw new Error(data.message || '获取数据失败')
        }
        
        // 正常返回 Blob
        return response.data
    },

    // 获取过去七天的用水量趋势
    getWaterTrendsForTheWeek: async (campus: number): Promise<{ day: string; usage: number }[]> => {
        try {
            const res = await iotDataApi.get<{ data: { campus: number; time: string; schoolUsage: number }[] }>('/Data/waterTrendsForTheWeek', {
                params: { campus }
            })
            const data = res?.data?.data || res?.data || []
            return data.map(item => ({
                day: new Date(item.time).toLocaleDateString('zh-CN', { weekday: 'short' }),
                usage: item.schoolUsage || 0
            }))
        } catch (error) {
            console.error('获取本周用水趋势失败:', error)
            return []
        }
    }
}
