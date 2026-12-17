import { useState, useEffect } from 'react'
import {
  Button,
  Tag,
  Alert,
  InputNumber,
  Select,
  Slider,
  Space,
  App as AntApp,
} from 'antd'
import {
  ReloadOutlined,
  PlayCircleOutlined,
  PauseCircleOutlined,
  PoweroffOutlined,
  CloudOutlined,
  DeploymentUnitOutlined,
  UndoOutlined,
  DisconnectOutlined,
} from '@ant-design/icons'
import { Droplets, Activity } from 'lucide-react'
import {
  iotApi,
  generateDeviceId,
  generateWaterQualitySensorId,
  type IotDeviceConfig,
} from '@/api/iot'
import AppLayout from '@/components/AppLayout'
import ElasticSegmented from '@/components/ElasticSegmented'
import { PALETTE } from '@/theme/themeConfig'

type SimMode = 'normal' | 'leaking' | 'burstPipe' | 'shows'
type TwinTab = 'simulation' | 'devices' | 'topology'

const CAMPUS_OPTIONS = [
  { value: 1, label: '花园校区' },
  { value: 2, label: '龙子湖校区' },
  { value: 3, label: '江淮校区' },
]

const formatConfigNumber = (value: number, maximumFractionDigits = 8) =>
  value.toLocaleString('zh-CN', { maximumFractionDigits })

function ConfigMetric({
  label,
  value,
  unit,
}: {
  label: string
  value: string | number
  unit?: string
}) {
  return (
    <div className="py-2.5 flex items-center justify-between gap-4 border-b border-[#F1F5F9] last:border-b-0">
      <span className="text-xs text-[#64748B]">{label}</span>
      <span className="font-num text-sm font-semibold text-[#111827] text-right">
        {value} {unit && <span className="text-xs font-normal text-[#94A3B8]">{unit}</span>}
      </span>
    </div>
  )
}

export default function DigitalTwin() {
  const { message: msgApi, modal } = AntApp.useApp()

  const [activeTab, setActiveTab] = useState<TwinTab>('simulation')
  const [deviceCount, setDeviceCount] = useState(0)
  const [isInitialized, setIsInitialized] = useState(false)
  const [isMetersRunning, setIsMetersRunning] = useState(false)
  const [isSensorsRunning, setIsSensorsRunning] = useState(false)
  const [isValvesOpen, setIsValvesOpen] = useState(true)
  const [simMode, setSimMode] = useState<SimMode>('normal')
  const [simTime, setSimTime] = useState<number>(43200)
  const [simSeason, setSimSeason] = useState<number>(1)
  const [isAnyTaskRunning, setIsAnyTaskRunning] = useState(false)

  const [buildingConfig, setBuildingConfig] = useState({
    dormitoryBuildings: 3,
    educationBuildings: 2,
    experimentBuildings: 1,
    floors: 6,
    rooms: 10,
  })

  const [deviceConfig, setDeviceConfig] = useState<IotDeviceConfig | null>(null)
  const [deviceConfigLoading, setDeviceConfigLoading] = useState(false)
  const [deviceConfigError, setDeviceConfigError] = useState<string | null>(null)

  const [meterOfflineSelect, setMeterOfflineSelect] = useState({
    campus: 1,
    building: 1,
    floor: 1,
    unit: 1,
  })

  const [sensorOfflineSelect, setSensorOfflineSelect] = useState({
    campus: 1,
    building: 1,
    floor: 1,
  })

  const [loading, setLoading] = useState(false)

  const fetchDeviceStatus = async () => {
    try {
      const [count, initialized, taskStatus] = await Promise.all([
        iotApi.getDeviceNums(),
        iotApi.checkIsInitialized(),
        iotApi.getTaskStatus(),
      ])
      setDeviceCount(count)
      setIsInitialized(initialized)
      setIsMetersRunning(taskStatus.meterRunning)
      setIsSensorsRunning(taskStatus.sensorRunning)
      setIsAnyTaskRunning(taskStatus.meterRunning || taskStatus.sensorRunning)
    } catch (error) {
      console.error('获取设备状态失败:', error)
    }
  }

  const fetchBuildingConfig = async () => {
    try {
      const config = await iotApi.getBuildingConfig()
      const total = config.totalBuildings
      const edu = config.educationStart
      const exp = config.experimentStart
      setBuildingConfig({
        educationBuildings: edu,
        experimentBuildings: exp - edu,
        dormitoryBuildings: total - exp + 1,
        floors: config.floors,
        rooms: config.rooms,
      })
    } catch (error) {
      console.error('获取配置失败:', error)
    }
  }

  const fetchDeviceConfig = async () => {
    setDeviceConfigLoading(true)
    setDeviceConfigError(null)
    try {
      const config = await iotApi.getDeviceConfig()
      setDeviceConfig(config)
    } catch {
      setDeviceConfig(null)
      setDeviceConfigError('暂时无法读取 IoT-device 当前配置，请确认服务和 Nacos 连接正常。')
    } finally {
      setDeviceConfigLoading(false)
    }
  }

  const fetchSimulatorMode = async () => {
    try {
      const mode = await iotApi.getSimulatorMode()
      if (mode) setSimMode(mode as SimMode)
    } catch (error) {
      console.error('获取模拟模式失败:', error)
    }
  }

  useEffect(() => {
    fetchDeviceStatus()
    fetchBuildingConfig()
    fetchDeviceConfig()
    fetchSimulatorMode()

    iotApi
      .getSeason()
      .then((season) => setSimSeason(season))
      .catch(() => {})

    const interval = setInterval(fetchDeviceStatus, 5000)
    return () => clearInterval(interval)
  }, [])

  const notifyResult = (result: { success: boolean; message: string }, successText?: string) => {
    if (result.success) {
      msgApi.success(successText || result.message || '操作成功')
    } else {
      msgApi.error(result.message || '操作失败')
    }
  }

  const handleInit = () => {
    modal.confirm({
      title: '确认初始化设备',
      content: '这将根据当前楼宇配置创建虚拟设备，是否继续？',
      okText: '确认初始化',
      cancelText: '取消',
      onOk: async () => {
        setLoading(true)
        try {
          const result = await iotApi.initDevices(buildingConfig)
          notifyResult(result, '设备初始化成功')
          await fetchDeviceStatus()
        } catch {
          msgApi.error('初始化失败')
        } finally {
          setLoading(false)
        }
      },
    })
  }

  const handleReset = () => {
    modal.confirm({
      title: '确认重置设备',
      content: '这将停止所有设备并清除当前设备拓扑与运行数据，是否继续？',
      okText: '确认重置',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: async () => {
        setLoading(true)
        try {
          await iotApi.stopAllMeters()
          await iotApi.stopAllSensors()
          const result = await iotApi.resetDevices()
          notifyResult(result, '设备重置成功')
          await fetchDeviceStatus()
        } catch {
          msgApi.error('重置失败')
        } finally {
          setLoading(false)
        }
      },
    })
  }

  const handleStopMeters = async () => {
    setLoading(true)
    try {
      const result = await iotApi.stopAllMeters()
      notifyResult(result)
      if (result.success) await fetchDeviceStatus()
    } catch {
      msgApi.error('停止水表失败')
    } finally {
      setLoading(false)
    }
  }

  const handleStopSensors = async () => {
    setLoading(true)
    try {
      const result = await iotApi.stopAllSensors()
      notifyResult(result)
      if (result.success) await fetchDeviceStatus()
    } catch {
      msgApi.error('停止传感器失败')
    } finally {
      setLoading(false)
    }
  }

  const handleOfflineMeters = () => {
    const { campus, building, floor, unit } = meterOfflineSelect
    const deviceId = generateDeviceId(campus, building, floor, unit)
    const locationLabel = `${CAMPUS_OPTIONS.find((c) => c.value === campus)?.label} ${building}号楼 ${floor}层 ${unit}室`

    modal.confirm({
      title: '确认水表设备下线',
      content: `位置: ${locationLabel}（设备 ID: ${deviceId}）`,
      okText: '确认下线',
      cancelText: '取消',
      onOk: async () => {
        setLoading(true)
        try {
          const result = await iotApi.offlineMeters([deviceId])
          notifyResult(result, `水表 ${locationLabel} 已下线`)
          if (result.success) await fetchDeviceStatus()
        } catch {
          msgApi.error('水表下线失败')
        } finally {
          setLoading(false)
        }
      },
    })
  }

  const handleOfflineSensors = () => {
    const { campus, building, floor } = sensorOfflineSelect
    const deviceId = generateWaterQualitySensorId(campus, building, floor)
    const locationLabel = `${CAMPUS_OPTIONS.find((c) => c.value === campus)?.label} ${building}号楼 ${floor}层`

    modal.confirm({
      title: '确认传感器设备下线',
      content: `位置: ${locationLabel}（设备 ID: ${deviceId}）`,
      okText: '确认下线',
      cancelText: '取消',
      onOk: async () => {
        setLoading(true)
        try {
          const result = await iotApi.offlineSensors([deviceId])
          notifyResult(result, `传感器 ${locationLabel} 已下线`)
          if (result.success) await fetchDeviceStatus()
        } catch {
          msgApi.error('传感器下线失败')
        } finally {
          setLoading(false)
        }
      },
    })
  }

  const handleToggleValves = async () => {
    setLoading(true)
    try {
      const result = isValvesOpen ? await iotApi.closeAllValves() : await iotApi.openAllValves()
      if (result.success) {
        msgApi.success(result.message)
        setIsValvesOpen(!isValvesOpen)
      } else {
        msgApi.error(result.message)
      }
    } catch {
      msgApi.error('阀门控制失败')
    } finally {
      setLoading(false)
    }
  }

  const handleChangeMode = async (mode: SimMode) => {
    setLoading(true)
    try {
      setSimMode(mode)
      const result = await iotApi.changeSimulatorMode(mode)
      const modeText =
        mode === 'normal'
          ? '正常'
          : mode === 'shows'
          ? '演示'
          : mode === 'leaking'
          ? '漏水'
          : '爆管'
      notifyResult(result, `已切换至${modeText}模式`)
      if (result.success) fetchSimulatorMode()
    } catch {
      msgApi.error('切换模式失败')
    } finally {
      setLoading(false)
    }
  }

  const handleChangeTime = async (time: number) => {
    setLoading(true)
    try {
      await iotApi.changeTime(time)
      setSimTime(time)
      msgApi.success('模拟时间已更新')
    } catch {
      msgApi.error('更改时间失败')
    } finally {
      setLoading(false)
    }
  }

  const handleChangeSeason = async (season: number) => {
    setLoading(true)
    try {
      await iotApi.changeSeason(season)
      setSimSeason(season)
      const label = season === 1 ? '春季' : season === 2 ? '夏季' : season === 3 ? '秋季' : '冬季'
      msgApi.success(`已切换至${label}`)
    } catch {
      msgApi.error('更改季节失败')
    } finally {
      setLoading(false)
    }
  }

  const totalBuildings =
    buildingConfig.dormitoryBuildings +
    buildingConfig.educationBuildings +
    buildingConfig.experimentBuildings
  const sensorCount = totalBuildings * buildingConfig.floors
  const currentHourBucket = Math.floor(simTime / 3600)
  const simTimeFormatted = `${Math.floor(simTime / 3600)
    .toString()
    .padStart(2, '0')}:${Math.floor((simTime % 3600) / 60)
    .toString()
    .padStart(2, '0')}`

  const simModeLabel =
    simMode === 'normal'
      ? '正常模式'
      : simMode === 'leaking'
      ? '漏水模拟'
      : simMode === 'burstPipe'
      ? '爆管模拟'
      : '演示模式'

  return (
    <AppLayout
      headerExtra={
        <div className="flex items-center gap-3 flex-wrap">
          <ElasticSegmented
            size="md"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'simulation', label: '运行与仿真' },
              { value: 'devices', label: '设备控制' },
              { value: 'topology', label: '拓扑与参数' },
            ]}
          />

          <Button
            icon={<ReloadOutlined spin={loading} />}
            onClick={() => {
              fetchDeviceStatus()
              fetchBuildingConfig()
              fetchDeviceConfig()
            }}
            className="h-10 px-4 rounded-full"
          >
            刷新状态
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* 第一层：紧凑 4 栏状态总览条（均衡对齐，无孤儿卡片） */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <div className="bento-card p-5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#64748B]">拓扑初始化</div>
              <div className="text-xl font-semibold text-[#111827] mt-1">
                {isInitialized ? '已初始化' : '未初始化'}
              </div>
              <div className="font-num text-xs text-[#94A3B8] mt-1">
                {totalBuildings} 栋 · {buildingConfig.floors} 层
              </div>
            </div>
            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
                isInitialized
                  ? 'bg-[#EEF4FD] text-[#2568D4]'
                  : 'bg-[#F1F5F9] text-[#64748B]'
              }`}
            >
              <DeploymentUnitOutlined style={{ fontSize: 18 }} />
            </span>
          </div>

          <div className="bento-card p-5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#64748B]">虚拟水表</div>
              <div className="font-num text-xl font-semibold text-[#111827] mt-1">
                {deviceCount} <span className="text-xs font-normal text-[#64748B]">台</span>
              </div>
              <div className="mt-1">
                <Tag color={isMetersRunning ? 'processing' : 'default'} className="m-0">
                  {isMetersRunning ? '运行中' : '已停止'}
                </Tag>
              </div>
            </div>
            <span className="w-10 h-10 rounded-full bg-[#EEF4FD] text-[#2568D4] flex items-center justify-center flex-shrink-0">
              <Droplets size={18} />
            </span>
          </div>

          <div className="bento-card p-5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#64748B]">水质传感器</div>
              <div className="font-num text-xl font-semibold text-[#111827] mt-1">
                {sensorCount} <span className="text-xs font-normal text-[#64748B]">台</span>
              </div>
              <div className="mt-1">
                <Tag color={isSensorsRunning ? 'processing' : 'default'} className="m-0">
                  {isSensorsRunning ? '运行中' : '已停止'}
                </Tag>
              </div>
            </div>
            <span className="w-10 h-10 rounded-full bg-[#EEF4FD] text-[#2568D4] flex items-center justify-center flex-shrink-0">
              <Activity size={18} />
            </span>
          </div>

          <div className="bento-card p-5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#64748B]">总管网阀门</div>
              <div className="text-xl font-semibold text-[#111827] mt-1">
                {isValvesOpen ? '开启正常' : '已关闭'}
              </div>
              <div className="mt-1">
                <Tag color="default" className="m-0">
                  {simModeLabel}
                </Tag>
              </div>
            </div>
            <span
              className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
              style={{
                backgroundColor: isValvesOpen ? PALETTE.brandSoft : PALETTE.warningSoft,
                color: isValvesOpen ? PALETTE.brand : PALETTE.warning,
              }}
            >
              <PoweroffOutlined style={{ fontSize: 18 }} />
            </span>
          </div>
        </div>

        {/* 第二层：顶部胶囊条切换对应控制区 */}
        {activeTab === 'simulation' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* 左宽区：环境与工况模拟 */}
            <div className="xl:col-span-7 bento-card p-6 space-y-6">
              <div className="flex items-center justify-between gap-3">
                <span className="text-base font-semibold text-[#111827]">环境与工况模拟</span>
                <span className="px-3 py-1 rounded-full bg-[#EEF4FD] text-[#2568D4] text-xs font-semibold">
                  {simModeLabel}
                </span>
              </div>

              <div>
                <div className="text-xs font-medium text-[#64748B] mb-2.5">模拟工况</div>
                <ElasticSegmented
                  size="md"
                  value={simMode}
                  onChange={(val) => handleChangeMode(val)}
                  className="w-full grid grid-cols-4"
                  optionClassName="text-center justify-center"
                  options={[
                    { value: 'normal', label: '正常模式' },
                    { value: 'shows', label: '演示模式' },
                    { value: 'leaking', label: '漏水模拟' },
                    { value: 'burstPipe', label: '爆管模拟' },
                  ]}
                />
              </div>

              <div className="pt-5 border-t border-[#F1F5F9] space-y-5">
                <div>
                  <div className="flex items-center justify-between text-xs font-medium text-[#64748B] mb-2">
                    <span>模拟时间</span>
                    <span className="font-num text-sm font-semibold text-[#2568D4]">
                      {simTimeFormatted}
                    </span>
                  </div>
                  <Slider
                    min={0}
                    max={86399}
                    value={simTime}
                    disabled={loading}
                    tooltip={{
                      formatter: (val = 0) =>
                        `${Math.floor(val / 3600)
                          .toString()
                          .padStart(2, '0')}:${Math.floor((val % 3600) / 60)
                          .toString()
                          .padStart(2, '0')}`,
                    }}
                    onChange={(val) => setSimTime(val)}
                    onChangeComplete={(val) => handleChangeTime(val)}
                  />
                  <div className="mt-2">
                    <ElasticSegmented
                      size="sm"
                      value={
                        [0, 6, 12, 18, 24].includes(currentHourBucket)
                          ? String(currentHourBucket)
                          : '12'
                      }
                      onChange={(val) => handleChangeTime(Number(val) * 3600)}
                      className="w-full grid grid-cols-5"
                      optionClassName="font-num text-center justify-center py-1.5"
                      options={[
                        { value: '0', label: '00:00' },
                        { value: '6', label: '06:00' },
                        { value: '12', label: '12:00' },
                        { value: '18', label: '18:00' },
                        { value: '24', label: '24:00' },
                      ]}
                    />
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-[#64748B] mb-2.5">模拟季节</div>
                  <ElasticSegmented
                    size="md"
                    value={String(simSeason)}
                    onChange={(val) => handleChangeSeason(Number(val))}
                    className="w-full grid grid-cols-4"
                    optionClassName="text-center justify-center"
                    options={[
                      { value: '1', label: '春季' },
                      { value: '2', label: '夏季' },
                      { value: '3', label: '秋季' },
                      { value: '4', label: '冬季' },
                    ]}
                  />
                </div>
              </div>
            </div>

            {/* 右窄区：核心任务启停与管网总阀 */}
            <div className="xl:col-span-5 bento-card p-6">
              <div className="text-base font-semibold text-[#111827] mb-2">任务与管网总阀</div>

              <div className="divide-y divide-[#F1F5F9]">
                <div className="py-4 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-[#EEF4FD] text-[#2568D4] flex items-center justify-center flex-shrink-0">
                      <Droplets size={16} />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-[#111827]">水表采集任务</div>
                      <div className="text-xs text-[#64748B]">
                        {isMetersRunning ? '上报运行中' : '已停止上报'}
                      </div>
                    </div>
                  </div>
                  <Space size="small">
                    <Button
                      size="small"
                      type="primary"
                      icon={<PlayCircleOutlined />}
                      disabled={loading || !isInitialized || isMetersRunning}
                      onClick={() => {
                        iotApi.startAllMeters().then((res) => {
                          notifyResult(res, '水表已全部开启')
                          if (res.success) fetchDeviceStatus()
                        })
                      }}
                    >
                      开启
                    </Button>
                    <Button
                      size="small"
                      icon={<PauseCircleOutlined />}
                      disabled={!isMetersRunning}
                      onClick={handleStopMeters}
                    >
                      停止
                    </Button>
                  </Space>
                </div>

                <div className="py-4 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-[#EEF4FD] text-[#2568D4] flex items-center justify-center flex-shrink-0">
                      <Activity size={16} />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-[#111827]">水质传感器任务</div>
                      <div className="text-xs text-[#64748B]">
                        {isSensorsRunning ? '上报运行中' : '已停止上报'}
                      </div>
                    </div>
                  </div>
                  <Space size="small">
                    <Button
                      size="small"
                      type="primary"
                      icon={<PlayCircleOutlined />}
                      disabled={loading || !isInitialized || isSensorsRunning}
                      onClick={() => {
                        iotApi.startAllSensors().then((res) => {
                          notifyResult(res, '传感器已全部开启')
                          if (res.success) fetchDeviceStatus()
                        })
                      }}
                    >
                      开启
                    </Button>
                    <Button
                      size="small"
                      icon={<PauseCircleOutlined />}
                      disabled={!isSensorsRunning}
                      onClick={handleStopSensors}
                    >
                      停止
                    </Button>
                  </Space>
                </div>

                <div className="py-4 pb-1 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <span
                      className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{
                        backgroundColor: isValvesOpen ? PALETTE.brandSoft : PALETTE.warningSoft,
                        color: isValvesOpen ? PALETTE.brand : PALETTE.warning,
                      }}
                    >
                      <PoweroffOutlined />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-[#111827]">总管网阀门</div>
                      <div className="text-xs text-[#64748B]">
                        {isValvesOpen ? '开启 · 供水正常' : '关闭 · 供水已暂停'}
                      </div>
                    </div>
                  </div>
                  <Button
                    size="small"
                    type={isValvesOpen ? 'default' : 'primary'}
                    danger={isValvesOpen}
                    disabled={loading || !isInitialized}
                    onClick={handleToggleValves}
                  >
                    {isValvesOpen ? '关闭总阀' : '开启总阀'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'devices' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* 左宽区：单台水表与传感器精细控制 */}
            <div className="xl:col-span-7 space-y-5">
              <div className="bento-card p-6 space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-full bg-[#EEF4FD] text-[#2568D4] flex items-center justify-center">
                      <Droplets size={16} />
                    </span>
                    <span className="text-base font-semibold text-[#111827]">水表精细控制</span>
                  </div>
                  <Button
                    size="small"
                    danger
                    icon={<DisconnectOutlined />}
                    disabled={loading || !isInitialized}
                    onClick={() => {
                      modal.confirm({
                        title: '确认水表全部下线？',
                        okText: '确认',
                        okButtonProps: { danger: true },
                        cancelText: '取消',
                        onOk: async () => {
                          const res = await iotApi.offlineMeters([])
                          notifyResult(res, '水表已全部下线')
                          if (res.success) fetchDeviceStatus()
                        },
                      })
                    }}
                  >
                    水表全部下线
                  </Button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Select
                    value={meterOfflineSelect.campus}
                    onChange={(val) =>
                      setMeterOfflineSelect({
                        ...meterOfflineSelect,
                        campus: val,
                        building: 1,
                        floor: 1,
                        unit: 1,
                      })
                    }
                    options={CAMPUS_OPTIONS}
                  />
                  <Select
                    value={meterOfflineSelect.building}
                    onChange={(val) =>
                      setMeterOfflineSelect({
                        ...meterOfflineSelect,
                        building: val,
                        floor: 1,
                        unit: 1,
                      })
                    }
                    options={Array.from({ length: totalBuildings }, (_, i) => ({
                      value: i + 1,
                      label: `${i + 1}号楼`,
                    }))}
                  />
                  <Select
                    value={meterOfflineSelect.floor}
                    onChange={(val) =>
                      setMeterOfflineSelect({
                        ...meterOfflineSelect,
                        floor: val,
                        unit: 1,
                      })
                    }
                    options={Array.from({ length: buildingConfig.floors }, (_, i) => ({
                      value: i + 1,
                      label: `${i + 1}层`,
                    }))}
                  />
                  <Select
                    value={meterOfflineSelect.unit}
                    onChange={(val) =>
                      setMeterOfflineSelect({ ...meterOfflineSelect, unit: val })
                    }
                    options={Array.from({ length: buildingConfig.rooms }, (_, i) => ({
                      value: i + 1,
                      label: `${i + 1}室`,
                    }))}
                  />
                </div>

                <Space size="small" wrap>
                  <Button
                    type="primary"
                    disabled={loading || !isInitialized}
                    onClick={() => {
                      const deviceId = generateDeviceId(
                        meterOfflineSelect.campus,
                        meterOfflineSelect.building,
                        meterOfflineSelect.floor,
                        meterOfflineSelect.unit
                      )
                      iotApi.startMeters([deviceId]).then((res) => {
                        notifyResult(res, `水表 ${deviceId} 已开启`)
                        if (res.success) fetchDeviceStatus()
                      })
                    }}
                  >
                    开启此设备
                  </Button>
                  <Button
                    disabled={loading}
                    onClick={() => {
                      const deviceId = generateDeviceId(
                        meterOfflineSelect.campus,
                        meterOfflineSelect.building,
                        meterOfflineSelect.floor,
                        meterOfflineSelect.unit
                      )
                      iotApi.stopMeters([deviceId]).then((res) => {
                        notifyResult(res, `水表 ${deviceId} 已停止`)
                        if (res.success) fetchDeviceStatus()
                      })
                    }}
                  >
                    停止此设备
                  </Button>
                  <Button
                    danger
                    disabled={loading || !isInitialized}
                    onClick={handleOfflineMeters}
                  >
                    下线此设备
                  </Button>
                </Space>
              </div>

              <div className="bento-card p-6 space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-full bg-[#EEF4FD] text-[#2568D4] flex items-center justify-center">
                      <Activity size={16} />
                    </span>
                    <span className="text-base font-semibold text-[#111827]">水质传感器精细控制</span>
                  </div>
                  <Button
                    size="small"
                    danger
                    icon={<DisconnectOutlined />}
                    disabled={loading || !isInitialized}
                    onClick={() => {
                      modal.confirm({
                        title: '确认传感器全部下线？',
                        okText: '确认',
                        okButtonProps: { danger: true },
                        cancelText: '取消',
                        onOk: async () => {
                          const res = await iotApi.offlineSensors([])
                          notifyResult(res, '传感器已全部下线')
                          if (res.success) fetchDeviceStatus()
                        },
                      })
                    }}
                  >
                    传感器全部下线
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Select
                    value={sensorOfflineSelect.campus}
                    onChange={(val) =>
                      setSensorOfflineSelect({
                        ...sensorOfflineSelect,
                        campus: val,
                        building: 1,
                        floor: 1,
                      })
                    }
                    options={CAMPUS_OPTIONS}
                  />
                  <Select
                    value={sensorOfflineSelect.building}
                    onChange={(val) =>
                      setSensorOfflineSelect({
                        ...sensorOfflineSelect,
                        building: val,
                        floor: 1,
                      })
                    }
                    options={Array.from({ length: totalBuildings }, (_, i) => ({
                      value: i + 1,
                      label: `${i + 1}号楼`,
                    }))}
                  />
                  <Select
                    value={sensorOfflineSelect.floor}
                    onChange={(val) =>
                      setSensorOfflineSelect({ ...sensorOfflineSelect, floor: val })
                    }
                    options={Array.from({ length: buildingConfig.floors }, (_, i) => ({
                      value: i + 1,
                      label: `${i + 1}层`,
                    }))}
                  />
                </div>

                <Space size="small" wrap>
                  <Button
                    type="primary"
                    disabled={loading || !isInitialized}
                    onClick={() => {
                      const deviceId = generateWaterQualitySensorId(
                        sensorOfflineSelect.campus,
                        sensorOfflineSelect.building,
                        sensorOfflineSelect.floor
                      )
                      iotApi.startSensors([deviceId]).then((res) => {
                        notifyResult(res, `传感器 ${deviceId} 已开启`)
                        if (res.success) fetchDeviceStatus()
                      })
                    }}
                  >
                    开启此设备
                  </Button>
                  <Button
                    disabled={loading}
                    onClick={() => {
                      const deviceId = generateWaterQualitySensorId(
                        sensorOfflineSelect.campus,
                        sensorOfflineSelect.building,
                        sensorOfflineSelect.floor
                      )
                      iotApi.stopSensors([deviceId]).then((res) => {
                        notifyResult(res, `传感器 ${deviceId} 已停止`)
                        if (res.success) fetchDeviceStatus()
                      })
                    }}
                  >
                    停止此设备
                  </Button>
                  <Button
                    danger
                    disabled={loading || !isInitialized}
                    onClick={handleOfflineSensors}
                  >
                    下线此设备
                  </Button>
                </Space>
              </div>
            </div>

            {/* 右窄区：生命周期高风险操作 */}
            <div className="xl:col-span-5 bento-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-[#111827]">设备初始化与重置</span>
                <Tag color="warning" className="m-0">
                  高风险操作
                </Tag>
              </div>

              <div className="space-y-3">
                <Button
                  size="large"
                  type="primary"
                  ghost
                  icon={<DeploymentUnitOutlined />}
                  disabled={loading || isInitialized}
                  onClick={handleInit}
                  className="w-full !h-20 !rounded-[16px] flex flex-col items-center justify-center gap-0.5"
                >
                  <span className="font-semibold">初始化设备</span>
                  <span className="text-xs opacity-75">按楼宇拓扑创建虚拟设备</span>
                </Button>

                <Button
                  size="large"
                  danger
                  icon={<UndoOutlined />}
                  disabled={loading || !isInitialized || isAnyTaskRunning}
                  onClick={handleReset}
                  className="w-full !h-20 !rounded-[16px] flex flex-col items-center justify-center gap-0.5"
                >
                  <span className="font-semibold">重置设备</span>
                  <span className="text-xs opacity-75">
                    {isAnyTaskRunning ? '请先停止运行中的设备任务' : '清除所有设备与运行数据'}
                  </span>
                </Button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'topology' && (
          <div className="space-y-5">
            {/* 楼宇拓扑配置 */}
            <div className="bento-card p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="text-base font-semibold text-[#111827]">楼宇拓扑配置</span>
                <Tag color={isInitialized ? 'default' : 'processing'} className="m-0">
                  {isInitialized ? '已锁定' : '可编辑'}
                </Tag>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                <div>
                  <label className="block text-xs text-[#64748B] mb-1.5">教学楼数量</label>
                  <InputNumber
                    min={1}
                    max={30}
                    value={buildingConfig.educationBuildings}
                    onChange={(val) =>
                      setBuildingConfig({ ...buildingConfig, educationBuildings: val || 1 })
                    }
                    disabled={isInitialized}
                    className="w-full font-num"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#64748B] mb-1.5">实验楼数量</label>
                  <InputNumber
                    min={1}
                    max={30}
                    value={buildingConfig.experimentBuildings}
                    onChange={(val) =>
                      setBuildingConfig({ ...buildingConfig, experimentBuildings: val || 1 })
                    }
                    disabled={isInitialized}
                    className="w-full font-num"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#64748B] mb-1.5">宿舍楼数量</label>
                  <InputNumber
                    min={1}
                    max={33}
                    value={buildingConfig.dormitoryBuildings}
                    onChange={(val) =>
                      setBuildingConfig({ ...buildingConfig, dormitoryBuildings: val || 1 })
                    }
                    disabled={isInitialized}
                    className="w-full font-num"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#64748B] mb-1.5">楼层数</label>
                  <InputNumber
                    min={1}
                    max={99}
                    value={buildingConfig.floors}
                    onChange={(val) => setBuildingConfig({ ...buildingConfig, floors: val || 1 })}
                    disabled={isInitialized}
                    className="w-full font-num"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#64748B] mb-1.5">每层单元数</label>
                  <InputNumber
                    min={1}
                    max={999}
                    value={buildingConfig.rooms}
                    onChange={(val) => setBuildingConfig({ ...buildingConfig, rooms: val || 1 })}
                    disabled={isInitialized}
                    className="w-full font-num"
                  />
                </div>
              </div>
              <p className="font-num text-xs text-[#64748B] mt-4 mb-0">
                预计规模：{totalBuildings} 栋 × {buildingConfig.floors} 层 × {buildingConfig.rooms}{' '}
                单元 = {totalBuildings * buildingConfig.floors * buildingConfig.rooms} 个水表 +{' '}
                {sensorCount} 个水质传感器
              </p>
            </div>

            {/* IoT-device 只读 Nacos 运行参数 */}
            <div className="bento-card p-6">
              <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                <span className="text-base font-semibold text-[#111827]">
                  IoT-device 运行参数
                </span>
                <Space size="small">
                  <Tag icon={<CloudOutlined />} color="processing" className="m-0">
                    Nacos 远端只读
                  </Tag>
                  <Button
                    size="small"
                    icon={<ReloadOutlined spin={deviceConfigLoading} />}
                    onClick={fetchDeviceConfig}
                    disabled={deviceConfigLoading}
                  >
                    刷新配置
                  </Button>
                </Space>
              </div>

              {deviceConfigError ? (
                <Alert type="warning" showIcon title={deviceConfigError} />
              ) : deviceConfig ? (
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 pt-2">
                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#2568D4]">
                      服务与上报
                    </h4>
                    <div>
                      <ConfigMetric label="HTTP 端口" value={deviceConfig.port} />
                      <ConfigMetric label="离线判定阈值" value={deviceConfig.n} unit="周期" />
                      <ConfigMetric
                        label="水表上报频率"
                        value={formatConfigNumber(deviceConfig.meterReportFrequency)}
                        unit="ms"
                      />
                      <ConfigMetric
                        label="水表时间偏移"
                        value={formatConfigNumber(deviceConfig.meterTimeOffset)}
                        unit="ms"
                      />
                      <ConfigMetric
                        label="水质上报频率"
                        value={formatConfigNumber(deviceConfig.waterQualityReportFrequency)}
                        unit="ms"
                      />
                      <ConfigMetric
                        label="水质时间偏移"
                        value={formatConfigNumber(deviceConfig.waterQualityReportTimeOffset)}
                        unit="ms"
                      />
                    </div>
                  </div>

                  <div className="xl:border-l xl:border-[#F1F5F9] xl:pl-8">
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#2568D4]">
                      虚拟管网压力模型
                    </h4>
                    <div>
                      <ConfigMetric label="初始压力 p0" value={formatConfigNumber(deviceConfig.p0)} />
                      <ConfigMetric label="离散步长 step" value={formatConfigNumber(deviceConfig.step)} />
                      <ConfigMetric label="最小压力 pmin" value={formatConfigNumber(deviceConfig.pmin)} />
                      <ConfigMetric label="最大压力 pmax" value={formatConfigNumber(deviceConfig.pmax)} />
                      <ConfigMetric
                        label="不可信数据概率"
                        value={formatConfigNumber(deviceConfig.pnotCredible)}
                      />
                    </div>
                  </div>

                  <div className="xl:border-l xl:border-[#F1F5F9] xl:pl-8">
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#2568D4]">
                      行为参数
                    </h4>
                    <div>
                      <ConfigMetric
                        label="早八宿舍起床比例"
                        value={`${formatConfigNumber(deviceConfig.wakeUpDormRate * 100, 2)}%`}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-[#94A3B8] py-4 text-center">
                  {deviceConfigLoading ? '正在读取 Nacos 配置...' : '尚未读取到 IoT-device 配置'}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
