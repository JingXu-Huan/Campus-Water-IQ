import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { Button, Alert, Drawer, Input, Spin } from 'antd'
import { LayoutGroup, motion } from 'framer-motion'
import {
  ReloadOutlined,
  RobotOutlined,
  SunOutlined,
  SendOutlined,
  EnvironmentOutlined,
  AppstoreOutlined,
  CheckOutlined,
  UndoOutlined,
} from '@ant-design/icons'
import { iotApi } from '@/api/iot'
import { aiApi } from '@/api/ai'
import repair, { type CampusWarning } from '@/api/repair'
import AppLayout from '@/components/AppLayout'
import ElasticSegmented from '@/components/ElasticSegmented'
import { BentoGridContainer } from '@/components/BentoGridContainer'
import {
  DEFAULT_DASHBOARD_LAYOUT,
  loadDashboardLayout,
  saveDashboardLayout,
  isDefaultLayout,
  type CardId,
  type DashboardCardLayout,
} from '@/components/bentoLayout'
import {
  BentoZonesCard,
  BentoBreakdownCard,
  BentoTrendCapsuleCard,
  BentoQuotaCard,
  BentoSwingSpectrumCard,
  BentoDarkCampusCard,
  BentoReadinessGaugeCard,
  BentoForecastWarmCard,
  BentoActivityFeedCard,
  type TrendPoint,
  type CampusSwingData,
} from '@/components/BentoWidgets'
import { useAuthStore } from '@/store/authStore'

const CAMPUSES = [
  { id: 'huayuan', name: '花园校区', short: '花园', code: 'HY', schoolId: 1, city: '郑州', lat: 34.76, lon: 113.62 },
  { id: 'longzi', name: '龙子湖校区', short: '龙子湖', code: 'LZ', schoolId: 2, city: '郑州', lat: 34.76, lon: 113.62 },
  { id: 'jianghuai', name: '江淮校区', short: '江淮', code: 'JH', schoolId: 3, city: '信阳', lat: 32.13, lon: 114.09 },
]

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

  // 首页 Bento 卡片拖拽排布与尺寸预设状态
  const [layoutItems, setLayoutItems] = useState<DashboardCardLayout[]>(loadDashboardLayout)
  const [editLayoutMode, setEditLayoutMode] = useState(false)
  const hasCustomLayout = useMemo(() => !isDefaultLayout(layoutItems), [layoutItems])

  const handleLayoutChange = useCallback((next: DashboardCardLayout[]) => {
    setLayoutItems(next)
    saveDashboardLayout(next)
  }, [])

  const handleResetLayout = useCallback(() => {
    setLayoutItems(DEFAULT_DASHBOARD_LAYOUT)
    saveDashboardLayout(DEFAULT_DASHBOARD_LAYOUT)
  }, [])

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

  // 告警与分析状态
  const [warnings, setWarnings] = useState<CampusWarning[]>([])
  const [campusRate, setCampusRate] = useState<{ name: string; value: number }[]>([])
  const [regionRate, setRegionRate] = useState<{ name: string; value: number }[]>([])
  const [waterSwings, setWaterSwings] = useState<CampusSwingData | null>(null)
  const [unNormalUsage, setUnNormalUsage] = useState<number>(0)
  const [weeklyTrendData, setWeeklyTrendData] = useState<TrendPoint[]>(INITIAL_TREND_DATA)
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

  const weeklyTotal = useMemo(
    () => weeklyTrendData.reduce((acc, item) => acc + item.current, 0),
    [weeklyTrendData]
  )

  const fetchWaterUsageData = async () => {
    setLoading(true)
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
      }
    }

    try {
      const offlineList = await iotApi.getOfflineDeviceList(currentCampus.schoolId)
      setOfflineDevices(offlineList)
    } catch {
      setOfflineDevices([])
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
    try {
      const res = await iotApi.getCampusRate()
      const toPct = (v: unknown) => {
        const num = Number(v)
        return Number.isFinite(num) ? Number((num * 100).toFixed(1)) : 0
      }
      if (res && res[1] !== undefined) {
        setCampusRate([
          { name: '花园校区', value: toPct(res[1]) },
          { name: '龙子湖校区', value: toPct(res[2]) },
          { name: '江淮校区', value: toPct(res[3]) },
        ])
      }
    } catch (err) {
      console.error('获取校区占比失败:', err)
    }
  }

  const fetchRegionRate = async () => {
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
    try {
      const data = await iotApi.getUnNormalUsage(currentCampus.schoolId)
      setUnNormalUsage(data)
    } catch {
      setUnNormalUsage(0)
    }
  }

  const fetchWeeklyTrends = async (): Promise<boolean> => {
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
        <h1 className="text-lg font-semibold text-[#111827] leading-tight m-0">
          {getTimeGreeting()}，{nickname || '系统管理员'}
        </h1>
      }
      siderExtra={(collapsed) => (
        <div>
          {!collapsed && (
            <div className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
              切换校区
            </div>
          )}
          <LayoutGroup id="dashboard-campus-sider">
            <div className="space-y-1 relative">
              {CAMPUSES.map((campus) => {
                const active = selectedCampus === campus.id
                return (
                  <motion.button
                    key={campus.id}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setSelectedCampus(campus.id)}
                    title={collapsed ? campus.name : undefined}
                    className={`relative w-full h-10 px-3 rounded-full flex items-center gap-3 text-left transition-colors select-none ${
                      collapsed ? 'justify-center px-0' : ''
                    } ${
                      active
                        ? 'text-[#2568D4] font-semibold'
                        : 'text-[#475569] hover:text-[#111827] hover:bg-[#F1F5F9]/80 font-medium'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="dashboard-campus-sider-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 480,
                          damping: 30,
                          mass: 0.85,
                        }}
                        className="absolute inset-0 rounded-full bg-[#EEF4FD] border border-[#D4E4FA]"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className="relative z-10 w-5 h-5 flex items-center justify-center flex-shrink-0 transition-colors"
                      style={{ color: active ? '#2568D4' : '#64748B' }}
                    >
                      <EnvironmentOutlined style={{ fontSize: 18 }} />
                    </span>
                    {!collapsed && (
                      <div className="relative z-10 flex-1 min-w-0 flex items-center justify-between gap-2">
                        <span className="text-sm truncate">{campus.name}</span>
                        <span
                          className={`font-num text-[11px] ${
                            active ? 'text-[#2568D4]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {campus.code}
                        </span>
                      </div>
                    )}
                  </motion.button>
                )
              })}
            </div>
          </LayoutGroup>
        </div>
      )}
      headerExtra={
        <div className="flex items-center gap-3 flex-wrap">
          <ElasticSegmented
            size="md"
            value={selectedCampus}
            onChange={setSelectedCampus}
            options={CAMPUSES.map((c) => ({
              value: c.id,
              label: c.short,
            }))}
          />

          {(weather || weatherLoading) && (
            <div className="h-10 px-3.5 rounded-full border border-[#E5E9F0] bg-white hidden md:flex items-center gap-2 text-xs text-[#475569]">
              <SunOutlined style={{ color: '#2568D4' }} />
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
            className="h-10 px-4 rounded-full border-[#E5E9F0] bg-white text-[#111827] inline-flex items-center"
          >
            刷新
          </Button>

          <div className="flex items-center gap-1.5">
            <Button
              type={editLayoutMode ? 'primary' : 'default'}
              icon={editLayoutMode ? <CheckOutlined /> : <AppstoreOutlined />}
              onClick={() => setEditLayoutMode((v) => !v)}
              className={`h-10 px-4 rounded-full inline-flex items-center ${
                editLayoutMode
                  ? 'bg-[#0F1E33] border-[#0F1E33] text-white'
                  : 'border-[#E5E9F0] bg-white text-[#111827]'
              }`}
            >
              {editLayoutMode ? '完成布局' : '调整布局'}
            </Button>

            {(editLayoutMode || hasCustomLayout) && (
              <Button
                icon={<UndoOutlined />}
                onClick={handleResetLayout}
                aria-label="恢复默认布局"
                title="恢复默认 1:2:1 布局"
                className="h-10 px-3.5 rounded-full border-[#E5E9F0] bg-white text-[#475569] hover:text-[#2568D4] inline-flex items-center justify-center"
              >
                恢复默认
              </Button>
            )}
          </div>

          <Button
            type="primary"
            icon={<RobotOutlined />}
            onClick={() => setShowChatBot(true)}
            className="h-10 px-4 rounded-full bg-[#2568D4] border-[#2568D4] text-white inline-flex items-center"
          >
            AI 用水助手
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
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
            className="rounded-[16px]"
          />
        )}

        {/* 可自由拖拽排序与切换尺寸预设的 Bento 网格 */}
        <BentoGridContainer
          layout={layoutItems}
          onLayoutChange={handleLayoutChange}
          editMode={editLayoutMode}
          renderCard={(item, { compact, narrow }) => {
            const cardMap: Record<CardId, React.ReactNode> = {
              zones: (
                <BentoZonesCard
                  todayUsage={todayUsage}
                  changePct={todayChange.value}
                  isPositive={todayChange.isPositive}
                  regionData={regionRate}
                  unNormalUsage={unNormalUsage}
                  compact={compact}
                />
              ),
              breakdown: (
                <BentoBreakdownCard
                  regionData={regionRate}
                  campusData={campusRate}
                  referenceUsage={todayUsage > 0 ? todayUsage : monthUsage}
                  compact={compact}
                />
              ),
              trend: (
                <BentoTrendCapsuleCard
                  campusName={currentCampus.name}
                  data={weeklyTrendData}
                  totalUsage={weeklyTotal > 0 ? weeklyTotal : monthUsage}
                  compact={compact}
                  narrow={narrow}
                />
              ),
              quota: (
                <BentoQuotaCard
                  monthUsage={monthUsage}
                  lastMonthSameDay={lastMonthSameDay}
                  changePct={monthChange.value}
                  isPositive={monthChange.isPositive}
                  compact={compact}
                />
              ),
              swing: (
                <BentoSwingSpectrumCard
                  campusSchoolId={currentCampus.schoolId}
                  waterSwings={waterSwings}
                  compact={compact}
                />
              ),
              darkCampus: (
                <BentoDarkCampusCard
                  campusRate={campusRate}
                  deviceCount={deviceCount}
                  onlineRatePct={onlineRatePct}
                  offlineCount={offlineDevices.length}
                  compact={compact}
                />
              ),
              readiness: (
                <BentoReadinessGaugeCard
                  healthyScore={healthyScore}
                  onlineRatePct={onlineRatePct}
                  unNormalUsage={unNormalUsage}
                  compact={compact}
                />
              ),
              forecast: (
                <BentoForecastWarmCard
                  campusName={currentCampus.name}
                  predictedTomorrowUsage={predictedTomorrowUsage}
                  weatherText={weather ? `${weather.temp}°C · ${weather.condition}` : null}
                  waterSuggestion={waterSuggestion}
                  loading={loading}
                  onRefresh={handleRefresh}
                  onOpenAi={() => setShowChatBot(true)}
                  compact={compact}
                />
              ),
              activity: (
                <BentoActivityFeedCard
                  warnings={warnings}
                  highUsageTimes={highUsageTimes}
                  onDismissWarning={dismissWarning}
                  onDismissAll={dismissAllWarnings}
                  compact={compact}
                />
              ),
            }
            return cardMap[item.id]
          }}
        />
      </div>

      {/* AI 用水助手抽屉 */}
      <Drawer
        open={showChatBot}
        onClose={() => setShowChatBot(false)}
        size={440}
        title={
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-full bg-[#EEF4FD] text-[#2568D4] flex items-center justify-center">
              <RobotOutlined style={{ fontSize: 15 }} />
            </span>
            <div>
              <div className="text-sm font-semibold text-[#111827]">AI 用水助手</div>
              <div className="text-xs font-normal text-[#64748B]">
                实时查询各校区与楼宇用水数据
              </div>
            </div>
          </div>
        }
        styles={{ body: { padding: 0, display: 'flex', flexDirection: 'column' } }}
      >
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F5F7FA]">
          {chatMessages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#2568D4] text-white rounded-br-sm'
                    : 'bg-white border border-[#E5E9F0] text-[#111827] rounded-bl-sm shadow-xs'
                }`}
              >
                {msg.content}
              </div>
            </div>
          ))}
          {chatLoading && (
            <div className="flex justify-start">
              <div className="bg-white border border-[#E5E9F0] px-3.5 py-2.5 rounded-2xl rounded-bl-sm flex items-center gap-2 text-xs text-[#64748B]">
                <Spin size="small" />
                <span>AI 正在分析数据...</span>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {chatMessages.length === 1 && (
          <div className="px-4 py-2.5 border-t border-[#F1F5F9] bg-white flex flex-wrap gap-1.5">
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

        <div className="p-3.5 border-t border-[#E5E9F0] bg-white flex items-center gap-2">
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
            className="bg-[#2568D4] border-[#2568D4]"
          >
            发送
          </Button>
        </div>
      </Drawer>
    </AppLayout>
  )
}
