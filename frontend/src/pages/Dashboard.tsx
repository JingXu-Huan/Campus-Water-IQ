import { useState, useEffect, useRef, useMemo } from 'react'
import { Button, Alert, Drawer, Input, Empty, Spin, Select, Tag } from 'antd'
import {
  ReloadOutlined,
  AlertOutlined,
  RobotOutlined,
  SunOutlined,
  SendOutlined,
  WifiOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  BarChartOutlined,
  SafetyCertificateOutlined,
  MoonOutlined,
  EnvironmentOutlined,
} from '@ant-design/icons'
import { Droplets } from 'lucide-react'
import { iotApi } from '@/api/iot'
import { aiApi } from '@/api/ai'
import repair, { type CampusWarning } from '@/api/repair'
import AppLayout from '@/components/AppLayout'
import MetricCard from '@/components/MetricCard'
import DashboardTrendCard, { type TrendPoint } from '@/components/DashboardTrendCard'
import WaterCompositionCard from '@/components/WaterCompositionCard'
import { useAuthStore } from '@/store/authStore'
import { PALETTE } from '@/theme/themeConfig'

const CAMPUSES = [
  { id: 'huayuan', name: '花园校区', short: '花', code: 'HY', schoolId: 1, city: '郑州', lat: 34.76, lon: 113.62 },
  { id: 'longzi', name: '龙子湖校区', short: '龙', code: 'LZ', schoolId: 2, city: '郑州', lat: 34.76, lon: 113.62 },
  { id: 'jianghuai', name: '江淮校区', short: '江', code: 'JH', schoolId: 3, city: '信阳', lat: 32.13, lon: 114.09 },
]

const DEVICE_TYPE_MAP: Record<string, string> = {
  METER: '水表告警',
  '1': '水表',
  '2': '水质传感器',
}

const CARD_TOOLTIPS = {
  todayUsage: '统计当日 00:00 至当前时间的总用水量。',
  monthUsage: '统计当月 1 日 00:00 至当前时间的总用水量。',
  devices: '显示当前在线的 IoT 设备数量及离线率。',
  healthScore: '综合评估所有设备的运行状态，满分 100 分。',
}

const INITIAL_TREND_DATA: TrendPoint[] = [
  { day: '周一', current: 0, baseline: 0 },
  { day: '周二', current: 0, baseline: 0 },
  { day: '周三', current: 0, baseline: 0 },
  { day: '周四', current: 0, baseline: 0 },
  { day: '周五', current: 0, baseline: 0 },
  { day: '周六', current: 0, baseline: 0 },
  { day: '周日', current: 0, baseline: 0 },
]

function getTimeGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return '早上好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

export default function Dashboard() {
  const { nickname } = useAuthStore()
  const [selectedCampus, setSelectedCampus] = useState('longzi')

  // AI 聊天机器人状态
  const [showChatBot, setShowChatBot] = useState(false)
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([
    {
      role: 'assistant',
      content: '你好！我是校园用水数据分析助手，可以帮你查询各校区、楼宇的用水数据。有什么想了解的吗？',
    },
  ])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)

  // 天气状态
  const [weather, setWeather] = useState<{
    temp: number
    condition: string
    humidity: number
    wind: string
  } | null>(null)
  const [weatherLoading, setWeatherLoading] = useState(false)

  // 核心业务指标
  const [todayUsage, setTodayUsage] = useState<number>(0)
  const [yesterdayUsage, setYesterdayUsage] = useState<number>(0)
  const [monthUsage, setMonthUsage] = useState<number>(0)
  const [lastMonthSameDay, setLastMonthSameDay] = useState<number>(0)
  const [deviceCount, setDeviceCount] = useState<number>(0)
  const [offlineDevices, setOfflineDevices] = useState<string[]>([])
  const [offlineRate, setOfflineRate] = useState<number>(0)
  const [healthyScore, setHealthyScore] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadingToday, setLoadingToday] = useState<boolean>(true)
  const [loadingMonth, setLoadingMonth] = useState<boolean>(true)
  const [loadingOffline, setLoadingOffline] = useState<boolean>(true)

  // 告警与分析状态
  const [warnings, setWarnings] = useState<CampusWarning[]>([])
  const [loadingWarnings, setLoadingWarnings] = useState(false)
  const [campusRate, setCampusRate] = useState<{ name: string; value: number }[]>([])
  const [loadingCampusRate, setLoadingCampusRate] = useState<boolean>(true)
  const [regionRate, setRegionRate] = useState<{ name: string; value: number }[]>([])
  const [loadingRegionRate, setLoadingRegionRate] = useState<boolean>(true)
  const [waterSwings, setWaterSwings] = useState<{
    school_1: number | null
    school_2: number | null
    school_3: number | null
  } | null>(null)
  const [unNormalUsage, setUnNormalUsage] = useState<number>(0)
  const [loadingUnNormal, setLoadingUnNormal] = useState<boolean>(true)
  const [weeklyTrendData, setWeeklyTrendData] = useState<TrendPoint[]>(INITIAL_TREND_DATA)
  const [loadingTrend, setLoadingTrend] = useState<boolean>(true)
  const [predictedTomorrowUsage, setPredictedTomorrowUsage] = useState<number | null>(null)
  const [waterSuggestion, setWaterSuggestion] = useState<string | null>(null)
  const [highUsageTimes, setHighUsageTimes] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const currentCampus = CAMPUSES.find((c) => c.id === selectedCampus) || CAMPUSES[1]

  const calculateChange = (current: number, previous: number): { value: number; isPositive: boolean } => {
    if (previous === 0) return { value: 0, isPositive: true }
    const change = ((current - previous) / previous) * 100
    return { value: Math.abs(change), isPositive: change >= 0 }
  }

  const todayChange = calculateChange(todayUsage, yesterdayUsage)
  const monthChange = calculateChange(monthUsage, lastMonthSameDay)

  const formatUsage = (value: number): string => {
    if (value >= 1000) {
      return `${(value / 1000).toFixed(2)}k`
    }
    return value.toFixed(1)
  }

  const weeklyTotal = useMemo(
    () => weeklyTrendData.reduce((acc, item) => acc + item.current, 0),
    [weeklyTrendData]
  )

  const fetchWaterUsageData = async () => {
    setLoading(true)
    setLoadingToday(true)
    setLoadingMonth(true)
    setLoadingWarnings(true)
    setError(null)

    try {
      const { todayUsage: todayData, monthUsage: monthData } = await iotApi.getWaterUsage(
        currentCampus.schoolId
      )
      setTodayUsage(todayData.data ?? 0)
      setYesterdayUsage(todayData.yesterday || 0)
      setMonthUsage(monthData.data ?? 0)
      setLastMonthSameDay(monthData.lastMonthSameDay ?? 0)
    } catch (err) {
      console.error('获取用水量数据失败:', err)
      setError('获取用水量数据失败')
    } finally {
      setLoadingToday(false)
      setLoadingMonth(false)
      setLoading(false)

      try {
        const onlineCount = await iotApi.getCampusOnlineDeviceCount(currentCampus.schoolId)
        setDeviceCount(onlineCount)
      } catch {
        setDeviceCount(0)
      }

      try {
        const rate = await iotApi.getOfflineRate()
        setOfflineRate(rate)
      } catch {
        setOfflineRate(0)
      }

      try {
        const score = await iotApi.getHealthyScore()
        setHealthyScore(score)
      } catch {
        setHealthyScore(0)
      }

      try {
        const warningList = await repair.getCampusWarnings(currentCampus.schoolId)
        setWarnings(warningList || [])
      } catch {
        setWarnings([])
      } finally {
        setLoadingWarnings(false)
      }
    }

    setLoadingOffline(true)
    try {
      const offlineList = await iotApi.getOfflineDeviceList(currentCampus.schoolId)
      setOfflineDevices(offlineList)
    } catch {
      setOfflineDevices([])
    } finally {
      setLoadingOffline(false)
    }
  }

  const fetchPrediction = async (schoolId: number) => {
    try {
      const result = await aiApi.predictTomorrowWaterUsage(schoolId)
      setPredictedTomorrowUsage(result?.usage ?? 0)
    } catch {
      setPredictedTomorrowUsage(null)
    }
  }

  const fetchWaterSuggestion = async () => {
    try {
      const result = await aiApi.getWaterSavingSuggestions()
      setWaterSuggestion(result ?? null)
    } catch {
      setWaterSuggestion(null)
    }
  }

  const fetchHighUsageTimes = async (schoolId: number) => {
    try {
      const times = await iotApi.getHighWaterUsageTime(schoolId)
      setHighUsageTimes(times || [])
    } catch {
      setHighUsageTimes([])
    }
  }

  const fetchCampusRate = async () => {
    setLoadingCampusRate(true)
    try {
      const res = await iotApi.getCampusRate()
      if (res && res[1] !== undefined) {
        setCampusRate([
          { name: '花园校区', value: Number((res[1] * 100).toFixed(1)) },
          { name: '龙子湖校区', value: Number((res[2] * 100).toFixed(1)) },
          { name: '江淮校区', value: Number((res[3] * 100).toFixed(1)) },
        ])
      }
    } catch (err) {
      console.error('获取校区占比失败:', err)
    } finally {
      setLoadingCampusRate(false)
    }
  }

  const fetchRegionRate = async () => {
    setLoadingRegionRate(true)
    try {
      const regions = [
        { id: 1, name: '教学楼' },
        { id: 2, name: '实验楼' },
        { id: 3, name: '宿舍楼' },
      ]
      const rateData = await Promise.all(
        regions.map(async (region) => {
          const rate = await iotApi.getUsageRateInCampus(region.id, currentCampus.schoolId)
          return {
            name: region.name,
            value: Number((rate * 100).toFixed(1)),
          }
        })
      )
      setRegionRate(rateData)
    } catch {
      setRegionRate([
        { name: '宿舍楼', value: 0 },
        { name: '教学楼', value: 0 },
        { name: '实验楼', value: 0 },
      ])
    } finally {
      setLoadingRegionRate(false)
    }
  }

  const fetchWaterSwings = async () => {
    try {
      const data = await iotApi.getWaterSwings()
      setWaterSwings(data)
    } catch {
      setWaterSwings(null)
    }
  }

  const fetchUnNormalUsage = async () => {
    setLoadingUnNormal(true)
    try {
      const data = await iotApi.getUnNormalUsage(currentCampus.schoolId)
      setUnNormalUsage(data)
    } catch {
      setUnNormalUsage(0)
    } finally {
      setLoadingUnNormal(false)
    }
  }

  // 同时获取当前校区与其他校区的 7 日趋势，用于双线对比（黑线基准 vs 强调色重点）
  const fetchWeeklyTrends = async (): Promise<boolean> => {
    setLoadingTrend(true)
    try {
      const otherIds = CAMPUSES.filter((c) => c.schoolId !== currentCampus.schoolId).map(
        (c) => c.schoolId
      )
      const [currentSeries, ...otherSeriesList] = await Promise.all([
        iotApi.getWaterTrendsForTheWeek(currentCampus.schoolId),
        ...otherIds.map((id) => iotApi.getWaterTrendsForTheWeek(id).catch(() => [])),
      ])

      if (currentSeries && currentSeries.length >= 7) {
        const merged: TrendPoint[] = currentSeries.map((item, idx) => {
          const peers = otherSeriesList
            .map((series) => series[idx]?.usage ?? 0)
            .filter((v) => Number.isFinite(v))
          const baseline =
            peers.length > 0 ? peers.reduce((a, b) => a + b, 0) / peers.length : 0
          return {
            day: item.day,
            current: item.usage,
            baseline: Number(baseline.toFixed(1)),
          }
        })
        setWeeklyTrendData(merged)
        return true
      }
      setWeeklyTrendData(INITIAL_TREND_DATA)
      return false
    } catch {
      setWeeklyTrendData(INITIAL_TREND_DATA)
      return false
    } finally {
      setLoadingTrend(false)
    }
  }

  const fetchWeather = async (lat: number, lon: number) => {
    setWeatherLoading(true)
    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=Asia/Shanghai`
      )
      const data = await res.json()
      if (data.current) {
        const c = data.current
        const conditions: Record<number, string> = {
          0: '晴',
          1: '晴间多云',
          2: '多云',
          3: '阴',
          45: '雾',
          48: '霜雾',
          51: '小毛毛雨',
          53: '中雨',
          55: '大雨',
          61: '小雨',
          63: '中雨',
          65: '大雨',
          71: '小雪',
          73: '中雪',
          75: '大雪',
          80: '阵雨',
          81: '阵雨',
          82: '强阵雨',
          95: '雷暴',
          96: '雷暴+冰雹',
          99: '强雷暴',
        }
        setWeather({
          temp: Math.round(c.temperature_2m),
          condition: conditions[c.weather_code] || '未知',
          humidity: c.relative_humidity_2m,
          wind: `${Math.round(c.wind_speed_10m)} km/h`,
        })
      }
    } catch {
      setWeather(null)
    } finally {
      setWeatherLoading(false)
    }
  }

  const handleRefresh = () => {
    fetchWaterUsageData()
    fetchUnNormalUsage()
    void fetchWeeklyTrends().then((hasSufficientHistory) => {
      if (hasSufficientHistory) {
        fetchPrediction(currentCampus.schoolId)
      } else {
        setPredictedTomorrowUsage(null)
      }
    })
    fetchRegionRate()
    fetchCampusRate()
    fetchWaterSwings()
  }

  const dismissWarning = async (id: string) => {
    try {
      await iotApi.dismissWarning([id])
      setWarnings((prev) => prev.filter((w) => w.id !== id))
    } catch (err) {
      console.error('清除告警失败:', err)
    }
  }

  const dismissAllWarnings = async () => {
    if (warnings.length === 0) return
    try {
      await iotApi.dismissAllWarnings(currentCampus.schoolId)
      setWarnings([])
    } catch (err) {
      console.error('清除所有告警失败:', err)
    }
  }

  const handleSendMessage = async (overrideMessage?: string) => {
    const text = (overrideMessage ?? chatInput).trim()
    if (!text || chatLoading) return

    if (!overrideMessage) {
      setChatInput('')
    }
    setChatMessages((prev) => [...prev, { role: 'user', content: text }])
    setChatLoading(true)

    try {
      const response = await aiApi.chatWithAgent(text)
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', content: response || '抱歉，我暂时无法回答这个问题。' },
      ])
    } catch {
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', content: '抱歉，出了点问题，请稍后重试。' },
      ])
    } finally {
      setChatLoading(false)
    }
  }

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  useEffect(() => {
    fetchWaterUsageData()
    fetchWaterSuggestion()
    fetchCampusRate()
    fetchWaterSwings()
    fetchUnNormalUsage()
    fetchWeather(currentCampus.lat, currentCampus.lon)
    void fetchWeeklyTrends().then((hasSufficientHistory) => {
      if (hasSufficientHistory) {
        fetchPrediction(currentCampus.schoolId)
      } else {
        setPredictedTomorrowUsage(null)
      }
    })
    fetchHighUsageTimes(currentCampus.schoolId)
    fetchRegionRate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCampus])

  const safeOfflineRate = Number.isFinite(offlineRate)
    ? Math.min(100, Math.max(0, offlineRate))
    : 0
  const onlineRatePct =
    deviceCount === 0 && offlineDevices.length > 0
      ? 0
      : Math.max(0, 100 - safeOfflineRate)

  return (
    <AppLayout
      greeting={
        <div>
          <h1 className="text-lg font-semibold text-[#111827] leading-tight m-0">
            {getTimeGreeting()}，{nickname || '系统管理员'}
          </h1>
          <p className="text-xs text-[#6B7280] mt-1 mb-0">
            {currentCampus.name}运行概览 · <span className="font-num">{warnings.length}</span> 条待处理告警
          </p>
        </div>
      }
      siderExtra={(collapsed) => (
        <div>
          {!collapsed && (
            <div className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#9CA3AF]">
              切换校区
            </div>
          )}
          <div className="space-y-1">
            {CAMPUSES.map((campus) => {
              const active = selectedCampus === campus.id
              return (
                <button
                  key={campus.id}
                  type="button"
                  onClick={() => setSelectedCampus(campus.id)}
                  title={collapsed ? campus.name : undefined}
                  className={`w-full h-10 px-3 rounded-[10px] flex items-center gap-3 text-left transition-colors ${
                    collapsed ? 'justify-center px-0' : ''
                  } ${
                    active
                      ? 'bg-white text-[#111827] border border-[#E5E7EB] shadow-card font-semibold'
                      : 'text-[#6B7280] hover:text-[#111827] hover:bg-[#ECEEF2]/70 border border-transparent font-medium'
                  }`}
                >
                  {/* 严格保持 20px 图标盒 + 12px 间隔，与系统导航共用同一条左边线 */}
                  <span
                    className="w-5 h-5 flex items-center justify-center flex-shrink-0"
                    style={{ color: active ? PALETTE.brand : '#9CA3AF' }}
                  >
                    <EnvironmentOutlined style={{ fontSize: 18 }} />
                  </span>
                  {!collapsed && (
                    <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                      <span className="text-sm truncate">{campus.name}</span>
                      <span className="font-num text-[11px] text-[#9CA3AF]">{campus.code}</span>
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
      headerExtra={
        <div className="flex items-center gap-3 flex-wrap">
          <Select
            value={selectedCampus}
            onChange={setSelectedCampus}
            className="h-10 w-[144px]"
            options={CAMPUSES.map((c) => ({
              label: c.name,
              value: c.id,
            }))}
          />

          {(weather || weatherLoading) && (
            <div className="h-10 px-3.5 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] hidden md:flex items-center gap-2 text-xs text-[#4B5563]">
              <SunOutlined style={{ color: PALETTE.brand }} />
              {weatherLoading ? (
                <span>天气加载中...</span>
              ) : (
                weather && (
                  <span className="font-num">
                    {weather.temp}°C · {weather.condition} · {weather.humidity}%
                  </span>
                )
              )}
            </div>
          )}

          <Button
            icon={<ReloadOutlined spin={loading} />}
            onClick={handleRefresh}
            disabled={loading}
            className="h-10 px-4 rounded-[10px] border-[#E5E7EB] text-[#374151] hover:text-[#111827] inline-flex items-center"
          >
            刷新
          </Button>

          <Button
            type="primary"
            icon={<RobotOutlined />}
            onClick={() => setShowChatBot(true)}
            className="h-10 px-4 rounded-[10px] inline-flex items-center"
          >
            AI 用水助手
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {error && (
          <Alert
            type="error"
            showIcon
            title={error}
            action={
              <Button size="small" onClick={handleRefresh}>
                重试
              </Button>
            }
            className="rounded-[12px]"
          />
        )}

        {/* 第一行：4 张指标卡片（间隔 24px），白卡嵌进灰色底托，分别切换 折线/柱形/头像组/进度环 四种插槽变体 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
          <MetricCard
            title="今日用水量"
            tooltip={CARD_TOOLTIPS.todayUsage}
            icon={<Droplets size={20} strokeWidth={2} />}
            tone="brand"
            loading={loadingToday}
            value={formatUsage(todayUsage)}
            unit="m³"
            slotConfig={{
              variant: 'sparkline',
              points: weeklyTrendData.map((d) => d.current),
            }}
            delta={`${todayChange.isPositive ? '+' : '-'}${todayChange.value.toFixed(1)}%`}
            deltaPositive
            subtitle={
              yesterdayUsage > 0 ? `昨日同期 ${formatUsage(yesterdayUsage)} m³` : '实时累计统计'
            }
          />

          <MetricCard
            title="本月用水量"
            tooltip={CARD_TOOLTIPS.monthUsage}
            icon={<BarChartOutlined style={{ fontSize: 20 }} />}
            tone="brand"
            loading={loadingMonth}
            value={formatUsage(monthUsage)}
            unit="m³"
            slotConfig={{
              variant: 'bars',
              points: weeklyTrendData.map((d) => d.current),
            }}
            delta={`${monthChange.isPositive ? '+' : '-'}${monthChange.value.toFixed(1)}%`}
            deltaPositive
            subtitle={
              lastMonthSameDay > 0
                ? `上月同期 ${formatUsage(lastMonthSameDay)} m³`
                : '本月累计统计'
            }
          />

          <MetricCard
            title="在线监控节点"
            tooltip={CARD_TOOLTIPS.devices}
            icon={<WifiOutlined style={{ fontSize: 20 }} />}
            tone="brand"
            loading={loading}
            value={deviceCount}
            unit="台"
            slotConfig={{
              variant: 'avatars',
              avatars: CAMPUSES.map((c) => ({
                label: c.short,
                hint: c.name,
                accent: c.id === selectedCampus,
              })),
              extraCount: Math.max(0, deviceCount - 3),
            }}
            delta={`在线 ${onlineRatePct.toFixed(1)}%`}
            deltaPositive={offlineRate === 0}
            subtitle={
              loadingOffline
                ? '状态同步中'
                : offlineDevices.length > 0
                ? `离线 ${offlineDevices.length} 台`
                : '设备全部在线'
            }
          />

          <MetricCard
            title="设备健康评分"
            tooltip={CARD_TOOLTIPS.healthScore}
            icon={<SafetyCertificateOutlined style={{ fontSize: 20 }} />}
            tone="brand"
            loading={loading}
            value={healthyScore.toFixed(1)}
            unit="/ 100"
            slotConfig={{
              variant: 'ring',
              percent: healthyScore,
            }}
            delta={healthyScore >= 85 ? '状态优' : '正常'}
            deltaPositive
            subtitle="综合离线率与异常事件"
          />
        </div>

        {/* 第二行：趋势图占 2/3，用水构成占 1/3，间隔 24px */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <DashboardTrendCard
              campusName={currentCampus.name}
              data={weeklyTrendData}
              totalUsage={weeklyTotal > 0 ? weeklyTotal : monthUsage}
              changePercent={todayChange.value}
              isPositiveChange={todayChange.isPositive}
              predictedTomorrowUsage={predictedTomorrowUsage}
              loading={loadingTrend}
            />
          </div>

          <div className="lg:col-span-1">
            <WaterCompositionCard
              regionData={regionRate}
              campusData={campusRate}
              totalReferenceUsage={todayUsage > 0 ? todayUsage : monthUsage}
              waterSuggestion={waterSuggestion}
              loading={loadingRegionRate && loadingCampusRate}
            />
          </div>
        </div>

        {/* 第三行：辅助运行监测（均沿用灰阶底托 + 等宽数字 + 24px 间隔） */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 夜间异常与校区波动 */}
          <div className="tray-shell flex flex-col justify-between">
            <div className="tray-inner-card p-5 flex-1">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <MoonOutlined style={{ fontSize: 18, color: PALETTE.brand }} />
                  <span className="text-sm font-medium text-[#6B7280]">夜间异常与波动监测</span>
                </div>
                <Tag
                  color={unNormalUsage > 0 ? 'error' : 'success'}
                  className="m-0 font-num"
                >
                  {unNormalUsage > 0 ? '存在异常' : '夜间平稳'}
                </Tag>
              </div>

              <div className="mb-4 pb-4 border-b border-[#F3F4F6]">
                <div className="text-xs text-[#6B7280] mb-1">00:00 - 05:00 异常流量</div>
                <div className="font-num text-2xl font-semibold text-[#111827]">
                  {loadingUnNormal ? '--' : formatUsage(unNormalUsage)}
                  <span className="text-xs font-normal text-[#6B7280] ml-1.5">m³</span>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-[#4B5563]">
                  <span>花园校区波动指数</span>
                  <span className="font-num font-semibold text-[#111827]">
                    {waterSwings?.school_1?.toFixed(1) ?? '--'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#4B5563]">
                  <span>龙子湖校区波动指数</span>
                  <span className="font-num font-semibold text-[#111827]">
                    {waterSwings?.school_2?.toFixed(1) ?? '--'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#4B5563]">
                  <span>江淮校区波动指数</span>
                  <span className="font-num font-semibold text-[#111827]">
                    {waterSwings?.school_3?.toFixed(1) ?? '--'}
                  </span>
                </div>
              </div>
            </div>
            <div className="px-3 pt-2.5 pb-1 text-xs text-[#6B7280]">
              用于快速排查管网夜间跑冒滴漏
            </div>
          </div>

          {/* 高峰用水时段 */}
          <div className="tray-shell flex flex-col justify-between">
            <div className="tray-inner-card p-5 flex-1">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <ClockCircleOutlined style={{ fontSize: 18, color: PALETTE.brand }} />
                  <span className="text-sm font-medium text-[#6B7280]">高峰用水时段</span>
                </div>
                <span className="font-num text-xs text-[#6B7280]">
                  {highUsageTimes.length} 个峰值
                </span>
              </div>

              {highUsageTimes.length > 0 ? (
                <div className="space-y-2.5">
                  {highUsageTimes.slice(0, 3).map((time, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-2.5 rounded-[10px] bg-[#F9FAFB] border border-[#E5E7EB]"
                    >
                      <span className="font-num text-sm font-semibold text-[#111827]">
                        {new Date(time).toLocaleTimeString('zh-CN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="text-xs text-[#6B7280]">流量峰值区间</span>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty
                  description="暂无高峰时段数据"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  className="my-6"
                />
              )}
            </div>
            <div className="px-3 pt-2.5 pb-1 text-xs text-[#6B7280]">
              支持错峰加压与蓄水调度决策
            </div>
          </div>

          {/* 最近设备告警 */}
          <div className="tray-shell flex flex-col justify-between">
            <div className="tray-inner-card p-5 flex-1">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <AlertOutlined style={{ fontSize: 18, color: PALETTE.brand }} />
                  <span className="text-sm font-medium text-[#6B7280]">最近设备告警</span>
                </div>
                <div className="flex items-center gap-2">
                  {warnings.length > 0 && (
                    <Button
                      size="small"
                      type="text"
                      icon={<DeleteOutlined />}
                      onClick={dismissAllWarnings}
                      className="text-xs text-[#6B7280]"
                    >
                      全部清除
                    </Button>
                  )}
                  <span className="font-num text-xs font-semibold text-[#111827]">
                    {warnings.length} 条
                  </span>
                </div>
              </div>

              {loadingWarnings ? (
                <div className="py-8 flex justify-center">
                  <Spin />
                </div>
              ) : warnings.length > 0 ? (
                <div className="space-y-2.5">
                  {warnings.slice(0, 2).map((warning) => {
                    const isWarn = warning.eventLevel === 'WARN' || warning.eventLevel === '1'
                    return (
                      <div
                        key={warning.id}
                        className="p-3 rounded-[10px] bg-[#F9FAFB] border border-[#E5E7EB]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-semibold text-[#111827] truncate">
                              {DEVICE_TYPE_MAP[warning.deviceType] || warning.deviceType}
                            </span>
                            <span className="font-num text-[11px] text-[#6B7280] bg-white px-1.5 py-0.5 rounded border border-[#E5E7EB]">
                              {warning.deviceCode}
                            </span>
                          </div>
                          <Tag color={isWarn ? 'warning' : 'error'} className="m-0">
                            {isWarn ? '警告' : '严重'}
                          </Tag>
                        </div>
                        <p className="text-xs text-[#4B5563] mt-1.5 mb-2 line-clamp-2">
                          {warning.eventDesc}
                        </p>
                        <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
                          <span className="font-num">
                            {warning.eventTime
                              ? new Date(warning.eventTime).toLocaleString('zh-CN')
                              : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => dismissWarning(warning.id)}
                            className="text-[#6B7280] hover:text-[#DC2626] transition-colors"
                          >
                            清除
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <Empty
                  image={
                    <CheckCircleOutlined style={{ fontSize: 32, color: PALETTE.success }} />
                  }
                  description="暂无告警，设备运行平稳"
                  className="my-4"
                />
              )}
            </div>
            <div className="px-3 pt-2.5 pb-1 flex items-center justify-between text-xs text-[#6B7280]">
              <span>系统自检事件（不含人工报修）</span>
              {offlineDevices.length > 0 && (
                <span className="font-num text-[#DC2626]">离线 {offlineDevices.length} 台</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* AI 用水助手抽屉 */}
      <Drawer
        open={showChatBot}
        onClose={() => setShowChatBot(false)}
        size={440}
        title={
          <div className="flex items-center gap-2.5">
            <RobotOutlined style={{ color: PALETTE.brand, fontSize: 18 }} />
            <div>
              <div className="text-sm font-semibold text-[#111827]">AI 用水助手</div>
              <div className="text-xs font-normal text-[#6B7280]">
                实时查询各校区与楼宇用水数据
              </div>
            </div>
          </div>
        }
        styles={{ body: { padding: 0, display: 'flex', flexDirection: 'column' } }}
      >
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F5F6F8]">
          {chatMessages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#2A6F8E] text-white rounded-br-sm'
                    : 'bg-white border border-[#E5E7EB] text-[#111827] rounded-bl-sm shadow-xs'
                }`}
              >
                {msg.content}
              </div>
            </div>
          ))}
          {chatLoading && (
            <div className="flex justify-start">
              <div className="bg-white border border-[#E5E7EB] px-3.5 py-2.5 rounded-2xl rounded-bl-sm flex items-center gap-2 text-xs text-[#6B7280]">
                <Spin size="small" />
                <span>AI 正在分析数据...</span>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {chatMessages.length === 1 && (
          <div className="px-4 py-2.5 border-t border-[#F3F4F6] bg-white flex flex-wrap gap-1.5">
            {[
              { label: '今日用水量', q: '龙子湖校区今天用水量是多少？' },
              { label: '用水占比', q: '各校区用水占比是多少？' },
              { label: '设备离线率', q: '设备离线率是多少？' },
              { label: '水质合格率', q: '水质合格率是多少？' },
            ].map((item) => (
              <Button
                key={item.label}
                size="small"
                shape="round"
                disabled={chatLoading}
                onClick={() => handleSendMessage(item.q)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        )}

        <div className="p-3.5 border-t border-[#E5E7EB] bg-white flex items-center gap-2">
          <Input
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onPressEnter={() => handleSendMessage()}
            placeholder="输入你的问题..."
            disabled={chatLoading}
          />
          <Button
            type="primary"
            icon={<SendOutlined />}
            loading={chatLoading}
            disabled={!chatInput.trim()}
            onClick={() => handleSendMessage()}
          >
            发送
          </Button>
        </div>
      </Drawer>
    </AppLayout>
  )
}
