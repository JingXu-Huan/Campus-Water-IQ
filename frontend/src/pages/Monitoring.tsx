import { useState, useEffect, useCallback, type ReactNode } from 'react'
import { Card, Tag, Button, Modal, Progress, Empty, Spin, Space, Collapse } from 'antd'
import { LayoutGroup, motion } from 'framer-motion'
import {
  ReloadOutlined,
  BankOutlined,
  ExperimentOutlined,
  HomeOutlined,
  WifiOutlined,
  DisconnectOutlined,
  DashboardOutlined,
  ExperimentTwoTone,
  EnvironmentOutlined,
} from '@ant-design/icons'
import { Droplets, Activity, Waves, Gauge } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts'
import {
  iotApi,
  generateDeviceId,
  generateWaterQualitySensorId,
  parseDeviceCode,
  BuildingInfo,
  BuildingType,
  DeviceFlowData,
  WaterQualityData,
  getBuildingConfig,
  getBuildingType,
} from '@/api/iot'
import { aiApi } from '@/api/ai'
import AppLayout from '@/components/AppLayout'
import WaterGauge from '@/components/WaterGauge'
import { PALETTE, chartTooltipStyle } from '@/theme/themeConfig'

const CAMPUS_MAP: Record<number, { name: string; code: string }> = {
  1: { name: '花园校区', code: 'HY' },
  2: { name: '龙子湖校区', code: 'LZ' },
  3: { name: '江淮校区', code: 'JH' },
}

const BUILDING_TYPE_CONFIG: Record<BuildingType, { name: string; icon: ReactNode }> = {
  education: { name: '教学楼', icon: <BankOutlined /> },
  experiment: { name: '实验楼', icon: <ExperimentOutlined /> },
  dormitory: { name: '宿舍楼', icon: <HomeOutlined /> },
}

const getBuildingsByCampus = async (campusNo: number) => {
  const config = await getBuildingConfig()
  const { educationStart, experimentStart, totalBuildings, floors, rooms } = config
  const campusName = CAMPUS_MAP[campusNo]?.name || '未知'
  const buildings: BuildingInfo[] = []

  for (let i = 1; i <= totalBuildings; i++) {
    const type = getBuildingType(i, educationStart, experimentStart)
    const typeConfig = BUILDING_TYPE_CONFIG[type]
    buildings.push({
      id: `${type}-${campusNo}-${i}`,
      type,
      name: `${campusName}${typeConfig.name}${i}号`,
      buildingNo: i,
      startIndex: i,
    })
  }

  return { buildings, floors, rooms }
}

const generateBuildingDeviceIds = (
  campusNo: number,
  buildingNo: number,
  floorCount = 6,
  unitsPerFloor = 4
): string[] => {
  const deviceIds: string[] = []
  for (let floor = 1; floor <= floorCount; floor++) {
    for (let unit = 1; unit <= unitsPerFloor; unit++) {
      deviceIds.push(generateDeviceId(campusNo, buildingNo, floor, unit))
    }
  }
  return deviceIds
}

export default function Monitoring() {
  const [selectedCampus, setSelectedCampus] = useState(2)
  const [selectedBuilding, setSelectedBuilding] = useState<BuildingInfo | null>(null)
  const [deviceData, setDeviceData] = useState<DeviceFlowData[]>([])
  const [waterQualityData, setWaterQualityData] = useState<WaterQualityData[]>([])
  const [loadingFlow, setLoadingFlow] = useState(false)
  const [loadingWaterQuality, setLoadingWaterQuality] = useState(false)
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date())
  const [selectedDevice, setSelectedDevice] = useState<DeviceFlowData | null>(null)

  const [buildings, setBuildings] = useState<BuildingInfo[]>([])
  const [buildingConfig, setBuildingConfig] = useState({ floors: 6, rooms: 10 })
  const [loadingBuildings, setLoadingBuildings] = useState(true)
  const [waterQualityScore, setWaterQualityScore] = useState<number>(0)
  const [waterQualitySuggestion, setWaterQualitySuggestion] = useState<string>('')
  const [waterQualityRate, setWaterQualityRate] = useState<number>(0)

  const campuses = [
    { id: 1, name: '花园校区', code: 'HY' },
    { id: 2, name: '龙子湖校区', code: 'LZ' },
    { id: 3, name: '江淮校区', code: 'JH' },
  ]

  useEffect(() => {
    const loadBuildings = async () => {
      setLoadingBuildings(true)
      try {
        const { buildings: buildingList, floors, rooms } = await getBuildingsByCampus(selectedCampus)
        setBuildings(buildingList)
        setBuildingConfig({ floors: floors || 6, rooms: rooms || 10 })
      } catch (error) {
        console.error('加载楼宇配置失败:', error)
      } finally {
        setLoadingBuildings(false)
      }
    }
    loadBuildings()
  }, [selectedCampus])

  const fetchBuildingData = useCallback(async () => {
    if (!selectedBuilding) return

    setLoadingFlow(true)
    let flowData: DeviceFlowData[] = []
    try {
      const deviceIds = generateBuildingDeviceIds(
        selectedCampus,
        selectedBuilding.buildingNo,
        buildingConfig.floors,
        buildingConfig.rooms
      )
      flowData = await iotApi.getBatchFlow(deviceIds)
      setDeviceData(flowData)
      setLastUpdate(new Date())
    } catch (error) {
      console.error('获取设备流量数据失败:', error)
    } finally {
      setLoadingFlow(false)
    }

    setLoadingWaterQuality(true)
    try {
      const actualFloors = [
        ...new Set(flowData.map((d) => parseDeviceCode(d.deviceId)?.floorNo).filter(Boolean)),
      ]
      const waterQualitySensorIds = actualFloors.map((floorNo) =>
        generateWaterQualitySensorId(selectedCampus, selectedBuilding.buildingNo, parseInt(floorNo!))
      )

      const [wqData, ...waterQualityScores] = (await Promise.all([
        iotApi.getBatchWaterQuality(waterQualitySensorIds),
        ...waterQualitySensorIds.map((id) => iotApi.getWaterQuality(id)),
      ])) as [WaterQualityData[], ...number[]]

      wqData.forEach((wq, index) => {
        wq.score = waterQualityScores[index]
      })
      setWaterQualityData(wqData)

      const validScores = waterQualityScores.filter((s) => s > 0)
      const avgScore =
        validScores.length > 0 ? validScores.reduce((a, b) => a + b, 0) / validScores.length : 0
      setWaterQualityScore(avgScore)

      if (wqData.length > 0 && validScores.length > 0) {
        try {
          const firstWq = wqData[0]
          const suggestion = await aiApi.getWaterQualitySuggestion(
            avgScore,
            firstWq.ph || 7.0,
            firstWq.chlorine || 0.5,
            firstWq.turbidity || 1.0
          )
          setWaterQualitySuggestion(suggestion || '')
        } catch {
          setWaterQualitySuggestion('')
        }
      }

      try {
        const qualityRate = await iotApi.getQualityRate()
        if (qualityRate !== null) {
          setWaterQualityRate(qualityRate)
        }
      } catch {
        // ignore
      }
    } catch (error) {
      console.error('获取水质数据失败:', error)
    } finally {
      setLoadingWaterQuality(false)
    }
  }, [selectedBuilding, selectedCampus, buildingConfig])

  useEffect(() => {
    if (selectedBuilding) {
      fetchBuildingData()
      const interval = setInterval(fetchBuildingData, 30000)
      return () => clearInterval(interval)
    }
  }, [selectedBuilding, fetchBuildingData])

  const onlineCount = deviceData.filter((d) => d.status === 'online').length
  const offlineCount = deviceData.filter((d) => d.status === 'offline').length
  const totalFlow = deviceData.reduce((sum, d) => sum + d.flow, 0)
  const onlineDevices = deviceData.filter((d) => d.status === 'online')
  const avgFlow = onlineCount > 0 ? onlineDevices.reduce((sum, d) => sum + d.flow, 0) / onlineCount : 0
  const avgPressure =
    onlineCount > 0 ? onlineDevices.reduce((s, d) => s + (d.pressure || 0), 0) / onlineCount : 0
  const avgTemperature =
    onlineCount > 0 ? onlineDevices.reduce((s, d) => s + (d.temperature || 0), 0) / onlineCount : 0
  const maxFlowRange = buildingConfig.floors * buildingConfig.rooms * 0.5

  const floorGroups = deviceData.reduce(
    (acc, device) => {
      const info = parseDeviceCode(device.deviceId)
      const floor = info?.floorNo ? parseInt(info.floorNo) : 1
      if (!acc[floor]) {
        acc[floor] = {
          devices: [],
          online: 0,
          totalFlow: 0,
          avgPressure: 0,
          avgTemp: 0,
          waterQuality: null as WaterQualityData | null,
        }
      }
      acc[floor].devices.push(device)
      if (device.status === 'online') {
        acc[floor].online++
        acc[floor].totalFlow += device.flow
        acc[floor].avgPressure += device.pressure || 0
        acc[floor].avgTemp += device.temperature || 0
      }
      return acc
    },
    {} as Record<
      number,
      {
        devices: DeviceFlowData[]
        online: number
        totalFlow: number
        avgPressure: number
        avgTemp: number
        waterQuality: WaterQualityData | null
      }
    >
  )

  waterQualityData.forEach((wq) => {
    const info = parseDeviceCode(wq.deviceId)
    if (info?.floorNo) {
      const floor = parseInt(info.floorNo)
      if (floorGroups[floor]) {
        floorGroups[floor].waterQuality = wq
      }
    }
  })

  const floors = Object.entries(floorGroups)
    .map(([floor, data]) => ({
      floor: parseInt(floor),
      ...data,
      avgFlow: data.online > 0 ? data.totalFlow / data.online : 0,
      avgPressure: data.online > 0 ? data.avgPressure / data.online : 0,
      avgTemp: data.online > 0 ? data.avgTemp / data.online : 0,
    }))
    .sort((a, b) => b.floor - a.floor)

  const qualityScoreTag =
    waterQualityScore >= 90 ? 'success' : waterQualityScore >= 70 ? 'warning' : 'error'

  return (
    <AppLayout
      siderExtra={(collapsed) => (
        <div>
          {!collapsed && (
            <div className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
              切换校区
            </div>
          )}
          <LayoutGroup id="monitoring-campus-sider">
            <div className="space-y-1 mb-4 relative">
              {campuses.map((campus) => {
                const active = selectedCampus === campus.id
                return (
                  <motion.button
                    key={campus.id}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      setSelectedCampus(campus.id)
                      setSelectedBuilding(null)
                    }}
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
                        layoutId="monitoring-campus-sider-pill"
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

          {!collapsed && (
            <>
              <div className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
                楼宇列表
              </div>
              {loadingBuildings ? (
                <div className="py-6 flex justify-center">
                  <Spin size="small" />
                </div>
              ) : (
                <LayoutGroup id="monitoring-building-sider">
                  <Collapse
                    ghost
                    size="small"
                    defaultActiveKey={['education', 'experiment', 'dormitory']}
                    items={(['education', 'experiment', 'dormitory'] as BuildingType[])
                      .map((type) => {
                        const typeBuildings = buildings.filter((b) => b.type === type)
                        if (typeBuildings.length === 0) return null
                        const config = BUILDING_TYPE_CONFIG[type]
                        return {
                          key: type,
                          label: (
                            <span className="text-xs font-semibold text-[#111827] flex items-center gap-2">
                              <span className="text-[#64748B]">{config.icon}</span>
                              <span>{config.name}</span>
                              <span className="font-num text-[#94A3B8] font-normal">
                                ({typeBuildings.length})
                              </span>
                            </span>
                          ),
                          children: (
                            <div className="space-y-1 pl-2 relative">
                              {typeBuildings.map((b) => {
                                const active = selectedBuilding?.id === b.id
                                return (
                                  <motion.button
                                    key={b.id}
                                    type="button"
                                    whileTap={{ scale: 0.97 }}
                                    onClick={() => setSelectedBuilding(b)}
                                    className={`relative w-full text-left px-3 py-1.5 rounded-full text-xs transition-colors truncate select-none ${
                                      active
                                        ? 'text-[#2568D4] font-semibold'
                                        : 'text-[#475569] hover:bg-[#F1F5F9]/80 hover:text-[#111827]'
                                    }`}
                                  >
                                    {active && (
                                      <motion.span
                                        layoutId="monitoring-building-sider-pill"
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
                                    <span className="relative z-10">{b.name}</span>
                                  </motion.button>
                                )
                              })}
                            </div>
                          ),
                        }
                      })
                      .filter((item): item is NonNullable<typeof item> => item !== null)}
                  />
                </LayoutGroup>
              )}
            </>
          )}
        </div>
      )}
      headerExtra={
        <Space size="small" wrap>
          {selectedBuilding && (
            <span className="h-10 px-3.5 rounded-full bg-[#EEF4FD] border border-[#D4E4FA] text-[#2568D4] text-xs font-semibold inline-flex items-center">
              {selectedBuilding.name}
            </span>
          )}
          {waterQualitySuggestion && (
            <span className="h-10 px-3.5 rounded-full bg-[#F8FAFC] border border-[#E5E9F0] text-[#475569] text-xs inline-flex items-center gap-1.5">
              <Waves className="w-3.5 h-3.5 text-[#2568D4]" />
              {waterQualitySuggestion}
            </span>
          )}
          <span className="font-num text-xs text-[#94A3B8] hidden sm:inline">
            更新于 {lastUpdate.toLocaleTimeString()}
          </span>
          <Button
            icon={<ReloadOutlined spin={loadingFlow} />}
            onClick={fetchBuildingData}
            disabled={loadingFlow || !selectedBuilding}
            className="h-10 px-4 rounded-full"
          >
            刷新
          </Button>
        </Space>
      }
    >
      {!selectedBuilding ? (
        <div className="h-full min-h-[420px] flex items-center justify-center">
          <Empty
            image={<BankOutlined style={{ fontSize: 48, color: PALETTE.textLight }} />}
            styles={{
              image: {
                height: 56,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
              },
            }}
            description="请从左侧边栏选择一栋楼宇开始实时监测"
          />
        </div>
      ) : (
        <div className="space-y-5">
          {/* 顶部实时概览卡片：统一主题蓝 + 灰阶，避免多色干扰读数 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <Card variant="outlined" className="soft-card rounded-2xl" styles={{ body: { padding: 16 } }}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#64748B] flex items-center gap-1.5 mb-1">
                    <Droplets className="w-3.5 h-3.5 text-[#2568D4]" />
                    总流量
                  </div>
                  <div className="font-num text-xl font-semibold text-[#111827]">
                    {totalFlow.toFixed(2)} <span className="text-xs font-normal text-[#94A3B8]">L/s</span>
                  </div>
                </div>
                <WaterGauge value={totalFlow} max={maxFlowRange} size={56} dynamicThreshold />
              </div>
            </Card>

            <Card variant="outlined" className="soft-card rounded-2xl" styles={{ body: { padding: 16 } }}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#64748B] flex items-center gap-1.5 mb-1">
                    <Activity className="w-3.5 h-3.5 text-[#2568D4]" />
                    平均流量
                  </div>
                  <div className="font-num text-xl font-semibold text-[#111827]">
                    {avgFlow.toFixed(2)} <span className="text-xs font-normal text-[#94A3B8]">L/s</span>
                  </div>
                </div>
                <WaterGauge value={avgFlow} max={0.5} size={56} color={PALETTE.brand} />
              </div>
            </Card>

            <Card variant="outlined" className="soft-card rounded-2xl" styles={{ body: { padding: 16 } }}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#64748B] flex items-center gap-1.5 mb-1">
                    <Gauge className="w-3.5 h-3.5 text-[#64748B]" />
                    平均水压
                  </div>
                  <div className="font-num text-xl font-semibold text-[#111827]">
                    {avgPressure.toFixed(2)} <span className="text-xs font-normal text-[#94A3B8]">MPa</span>
                  </div>
                </div>
                <WaterGauge
                  value={avgPressure}
                  max={Math.max(avgPressure * 1.5, 1)}
                  size={56}
                  color={PALETTE.brandLight}
                />
              </div>
            </Card>

            <Card variant="outlined" className="soft-card rounded-2xl" styles={{ body: { padding: 16 } }}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#64748B] flex items-center gap-1.5 mb-1">
                    <DashboardOutlined className="text-[#64748B]" />
                    平均水温
                  </div>
                  <div className="font-num text-xl font-semibold text-[#111827]">
                    {avgTemperature.toFixed(2)} <span className="text-xs font-normal text-[#94A3B8]">°C</span>
                  </div>
                </div>
                <WaterGauge
                  value={avgTemperature}
                  max={Math.max(avgTemperature * 1.5, 30)}
                  size={56}
                  color="#64748B"
                />
              </div>
            </Card>

            <Card variant="outlined" className="soft-card rounded-2xl" styles={{ body: { padding: 16 } }}>
              <div className="text-xs text-[#64748B] flex items-center justify-between mb-1.5">
                <span className="flex items-center gap-1.5">
                  <ExperimentTwoTone twoToneColor={PALETTE.brand} />
                  水质状况
                </span>
                {!loadingWaterQuality && (
                  <Tag color={qualityScoreTag} className="m-0 font-num">
                    {waterQualityScore.toFixed(0)} 分
                  </Tag>
                )}
              </div>
              {loadingWaterQuality ? (
                <Spin size="small" />
              ) : (
                <div className="flex items-baseline justify-between mt-2">
                  <span className="text-xs text-[#94A3B8]">合格率</span>
                  <span className="font-num text-lg font-semibold text-[#111827]">
                    {(waterQualityRate * 100).toFixed(1)}%
                  </span>
                </div>
              )}
            </Card>

            <Card variant="outlined" className="soft-card rounded-2xl" styles={{ body: { padding: 16 } }}>
              <div className="text-xs text-[#64748B] flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5">
                  {onlineCount > 0 ? (
                    <WifiOutlined className="text-[#2568D4]" />
                  ) : (
                    <DisconnectOutlined className="text-[#94A3B8]" />
                  )}
                  设备在线
                </span>
                <span className="font-num text-xs text-[#334155] font-medium">
                  {onlineCount}/{deviceData.length} 台
                </span>
              </div>
              <Progress
                percent={deviceData.length > 0 ? Math.round((onlineCount / deviceData.length) * 100) : 0}
                strokeColor={PALETTE.brand}
                railColor="#EDF1F7"
                size="small"
                className="mt-2"
              />
            </Card>
          </div>

          {/* 楼层图表对比 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card
              variant="outlined"
              title={<span className="text-base font-semibold text-[#111827]">各楼层流量对比</span>}
              className="soft-card rounded-2xl"
            >
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={floors.map((f) => ({ name: `${f.floor}F`, flow: f.totalFlow }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} unit=" L/s" />
                  <RechartsTooltip
                    formatter={(value: number | undefined) =>
                      value !== undefined ? [`${value.toFixed(2)} L/s`, '流量'] : ['无数据', '流量']
                    }
                    contentStyle={chartTooltipStyle}
                  />
                  <Bar dataKey="flow" fill={PALETTE.brand} radius={[6, 6, 0, 0]} barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </Card>

            <Card
              variant="outlined"
              title={<span className="text-base font-semibold text-[#111827]">各楼层水质分数</span>}
              className="soft-card rounded-2xl"
            >
              <ResponsiveContainer width="100%" height={200}>
                <BarChart
                  data={floors.map((f) => ({
                    name: `${f.floor}F`,
                    score: f.waterQuality?.score || 0,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <RechartsTooltip
                    formatter={(value: number | undefined) =>
                      value !== undefined && value > 0 ? [`${value.toFixed(0)} 分`, '水质分数'] : ['无数据', '水质分数']
                    }
                    contentStyle={chartTooltipStyle}
                  />
                  <Bar dataKey="score" fill={PALETTE.brandLight} radius={[6, 6, 0, 0]} barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </div>

          {/* 各房间设备详情 */}
          <Card
            variant="outlined"
            title={<span className="text-base font-semibold text-slate-800">各房间数据详情</span>}
            extra={
              <Space size="small">
                <Tag color="success" className="m-0">
                  在线 {onlineCount}
                </Tag>
                <Tag color="error" className="m-0">
                  离线 {offlineCount}
                </Tag>
              </Space>
            }
            className="soft-card rounded-2xl"
          >
            {loadingFlow && deviceData.length === 0 ? (
              <div className="py-12 flex justify-center">
                <Spin />
              </div>
            ) : (
              <div className="space-y-4">
                {loadingWaterQuality && waterQualityData.length === 0 && (
                  <div className="flex items-center justify-center py-2 text-xs text-slate-400 gap-2">
                    <Spin size="small" />
                    <span>正在加载水质数据...</span>
                  </div>
                )}

                {floors.map((floor) => (
                  <div key={floor.floor} className="border border-slate-200 rounded-2xl overflow-hidden">
                    {/* 楼层汇总头 */}
                    <div className="bg-[#F8FAFC] px-4 py-3 flex items-center justify-between flex-wrap gap-3 border-b border-[#E5E9F0]">
                      <Space>
                        <span className="font-num px-2.5 py-0.5 rounded-full bg-[#EEF4FD] text-[#2568D4] text-xs font-semibold">
                          {floor.floor}F
                        </span>
                        <span className="font-num text-xs text-[#64748B]">
                          {floor.online}/{floor.devices.length} 在线
                        </span>
                      </Space>

                      <div className="flex items-center gap-4 text-xs flex-wrap text-[#64748B]">
                        <span>
                          流量 <strong className="font-num text-[#2568D4]">{floor.avgFlow.toFixed(2)}</strong> L/s
                        </span>
                        <span>
                          水压 <strong className="font-num text-[#111827]">{floor.avgPressure.toFixed(2)}</strong> MPa
                        </span>
                        <span>
                          水温 <strong className="font-num text-[#111827]">{floor.avgTemp.toFixed(2)}</strong> °C
                        </span>
                        {floor.waterQuality && floor.waterQuality.status === 'online' && (
                          <>
                            <span>
                              浊度{' '}
                              <strong className="font-num text-[#111827]">
                                {(floor.waterQuality.turbidity ?? 0).toFixed(2)}
                              </strong>{' '}
                              NTU
                            </span>
                            <span>
                              pH{' '}
                              <strong className="font-num text-[#111827]">
                                {(floor.waterQuality.ph ?? 0).toFixed(2)}
                              </strong>
                            </span>
                            <span>
                              含氯{' '}
                              <strong className="font-num text-[#111827]">
                                {(floor.waterQuality.chlorine ?? 0).toFixed(2)}
                              </strong>{' '}
                              mg/L
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* 房间网格 */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 p-3 bg-white">
                      {floor.devices.map((device) => {
                        const online = device.status === 'online'
                        return (
                          <div
                            key={device.deviceId}
                            onClick={() => online && setSelectedDevice(device)}
                            className={`p-3 rounded-xl border text-center transition-all ${
                              online
                                ? 'bg-white border-slate-200 hover:border-primary-300 hover:shadow-sm cursor-pointer'
                                : 'bg-slate-50/80 border-slate-200/70 opacity-70 cursor-default'
                            }`}
                          >
                            <div className="text-xs font-semibold text-slate-700">
                              {parseDeviceCode(device.deviceId)?.unitNo} 单元
                            </div>
                            {online ? (
                              <>
                                <div className="text-lg font-semibold text-primary-600 mt-1">
                                  {device.flow.toFixed(2)}{' '}
                                  <span className="text-[11px] font-normal text-slate-400">L/s</span>
                                </div>
                                <div className="mt-1 flex justify-center gap-2 text-[11px] text-slate-500">
                                  <span>{device.pressure?.toFixed(2) || '--'} MPa</span>
                                  <span>{device.temperature?.toFixed(2) || '--'}°C</span>
                                </div>
                              </>
                            ) : (
                              <div className="py-2.5 text-xs text-slate-400">已离线</div>
                            )}
                          </div>
                        )
                      })}
                    </div>

                    {/* 楼层水质传感器 */}
                    {floor.waterQuality && (
                      <div className="border-t border-slate-200/70 px-4 py-3 bg-slate-50/60">
                        <div className="flex items-center justify-between mb-2">
                          <Space size="small">
                            <Waves className="w-4 h-4 text-[#2568D4]" />
                            <span className="text-xs font-medium text-slate-700">水质传感器</span>
                            <Tag color={floor.waterQuality.status === 'online' ? 'success' : 'error'} className="m-0">
                              {floor.waterQuality.status === 'online' ? '在线' : '离线'}
                            </Tag>
                          </Space>
                          {floor.waterQuality.score !== undefined && floor.waterQuality.score > 0 && (
                            <Tag
                              color={
                                floor.waterQuality.score >= 90
                                  ? 'success'
                                  : floor.waterQuality.score >= 70
                                  ? 'warning'
                                  : 'error'
                              }
                              className="m-0"
                            >
                              水质分数: {floor.waterQuality.score.toFixed(0)}
                            </Tag>
                          )}
                        </div>
                        {floor.waterQuality.status === 'online' && (
                          <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                            <div className="bg-white border border-slate-200/70 rounded-xl p-2">
                              <div className="text-[11px] text-slate-400">浊度</div>
                              <div className="font-semibold text-slate-700 mt-0.5">
                                {(floor.waterQuality.turbidity ?? 0).toFixed(2)} NTU
                              </div>
                            </div>
                            <div className="bg-white border border-slate-200/70 rounded-xl p-2">
                              <div className="text-[11px] text-slate-400">pH 值</div>
                              <div className="font-semibold text-slate-700 mt-0.5">
                                {(floor.waterQuality.ph ?? 0).toFixed(2)}
                              </div>
                            </div>
                            <div className="bg-white border border-slate-200/70 rounded-xl p-2">
                              <div className="text-[11px] text-slate-400">含氯量</div>
                              <div className="font-semibold text-slate-700 mt-0.5">
                                {(floor.waterQuality.chlorine ?? 0).toFixed(2)} mg/L
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 设备详情弹窗 */}
      <Modal
        open={Boolean(selectedDevice)}
        onCancel={() => setSelectedDevice(null)}
        footer={null}
        title={
          selectedDevice
            ? `${selectedBuilding?.name} - ${parseDeviceCode(selectedDevice.deviceId)?.unitNo} 单元`
            : ''
        }
        width={420}
      >
        {selectedDevice && (
          <div className="pt-2">
            <div className="grid grid-cols-3 gap-4 text-center mb-4">
              <div className="flex flex-col items-center">
                <WaterGauge value={selectedDevice.flow} max={0.5} size={90} color={PALETTE.brand} />
                <div className="mt-2 text-sm font-semibold text-slate-800">
                  {selectedDevice.flow.toFixed(2)} L/s
                </div>
                <div className="text-xs text-slate-400">实时流量</div>
              </div>

              <div className="flex flex-col items-center">
                <WaterGauge
                  value={selectedDevice.pressure || 0}
                  max={Math.max((selectedDevice.pressure || 0) * 1.5, 1)}
                  size={90}
                  color={PALETTE.teal}
                />
                <div className="mt-2 text-sm font-semibold text-slate-800">
                  {selectedDevice.pressure?.toFixed(2) || '--'} MPa
                </div>
                <div className="text-xs text-slate-400">水压</div>
              </div>

              <div className="flex flex-col items-center">
                <WaterGauge
                  value={selectedDevice.temperature || 0}
                  max={Math.max((selectedDevice.temperature || 0) * 1.5, 30)}
                  size={90}
                  color={PALETTE.warning}
                />
                <div className="mt-2 text-sm font-semibold text-slate-800">
                  {selectedDevice.temperature?.toFixed(2) || '--'} °C
                </div>
                <div className="text-xs text-slate-400">水温</div>
              </div>
            </div>

            <div className="text-center">
              <Tag color={selectedDevice.status === 'online' ? 'success' : 'error'}>
                {selectedDevice.status === 'online' ? '设备在线' : '设备离线'}
              </Tag>
            </div>
          </div>
        )}
      </Modal>
    </AppLayout>
  )
}
