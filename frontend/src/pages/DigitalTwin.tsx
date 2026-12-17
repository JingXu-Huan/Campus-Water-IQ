import { useState, useEffect } from 'react'
import {
  Card,
  Button,
  Tag,
  Alert,
  InputNumber,
  Select,
  Segmented,
  Slider,
  Collapse,
  Space,
  App as AntApp,
} from 'antd'
import {
  ReloadOutlined,
  PlayCircleOutlined,
  PauseCircleOutlined,
  PoweroffOutlined,
  SettingOutlined,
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
import MetricCard from '@/components/MetricCard'
import { PALETTE } from '@/theme/themeConfig'

type SimMode = 'normal' | 'leaking' | 'burstPipe' | 'shows'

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
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-slate-800">
        {value} {unit && <span className="text-xs font-normal text-slate-400">{unit}</span>}
      </p>
    </div>
  )
}

export default function DigitalTwin() {
  const { message: msgApi, modal } = AntApp.useApp()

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

  return (
    <AppLayout
      headerExtra={
        <Button
          icon={<ReloadOutlined spin={loading} />}
          onClick={() => {
            fetchDeviceStatus()
            fetchBuildingConfig()
            fetchDeviceConfig()
          }}
        >
          刷新状态
        </Button>
      }
    >
      <div className="mx-auto w-full max-w-[1600px] space-y-5">
        {/* 状态概览 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          <MetricCard
            title="设备初始化"
            icon={<DeploymentUnitOutlined />}
            tone={isInitialized ? 'success' : 'brand'}
            value={isInitialized ? '已初始化' : '未初始化'}
          />
          <MetricCard
            title="水表数量"
            icon={<Droplets className="w-5 h-5" />}
            tone="brand"
            value={deviceCount}
            unit="台"
          />
          <MetricCard
            title="水表运行"
            icon={isMetersRunning ? <PlayCircleOutlined /> : <PauseCircleOutlined />}
            tone={isMetersRunning ? 'success' : 'warning'}
            value={isMetersRunning ? '运行中' : '已停止'}
          />
          <MetricCard
            title="传感器数量"
            icon={<Activity className="w-5 h-5" />}
            tone="indigo"
            value={sensorCount}
            unit="台"
          />
          <MetricCard
            title="传感器运行"
            icon={isSensorsRunning ? <PlayCircleOutlined /> : <PauseCircleOutlined />}
            tone={isSensorsRunning ? 'success' : 'warning'}
            value={isSensorsRunning ? '运行中' : '已停止'}
          />
        </div>

        {/* 楼宇规模配置 */}
        <Card
          variant="outlined"
          title={
            <div>
              <div className="text-base font-semibold text-slate-800">楼宇拓扑配置</div>
              <div className="text-xs font-normal text-slate-400 mt-0.5">
                初始化前可调整设备规模；初始化后自动锁定，防止设备拓扑不一致
              </div>
            </div>
          }
          extra={
            <Tag color={isInitialized ? 'default' : 'success'} className="m-0">
              {isInitialized ? '已锁定' : '可编辑'}
            </Tag>
          }
          className="soft-card rounded-2xl"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs text-slate-500 mb-1.5">教学楼数量</label>
              <InputNumber
                min={1}
                max={30}
                value={buildingConfig.educationBuildings}
                onChange={(val) =>
                  setBuildingConfig({ ...buildingConfig, educationBuildings: val || 1 })
                }
                disabled={isInitialized}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1.5">实验楼数量</label>
              <InputNumber
                min={1}
                max={30}
                value={buildingConfig.experimentBuildings}
                onChange={(val) =>
                  setBuildingConfig({ ...buildingConfig, experimentBuildings: val || 1 })
                }
                disabled={isInitialized}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1.5">宿舍楼数量</label>
              <InputNumber
                min={1}
                max={33}
                value={buildingConfig.dormitoryBuildings}
                onChange={(val) =>
                  setBuildingConfig({ ...buildingConfig, dormitoryBuildings: val || 1 })
                }
                disabled={isInitialized}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1.5">楼层数</label>
              <InputNumber
                min={1}
                max={99}
                value={buildingConfig.floors}
                onChange={(val) => setBuildingConfig({ ...buildingConfig, floors: val || 1 })}
                disabled={isInitialized}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1.5">每层单元数</label>
              <InputNumber
                min={1}
                max={999}
                value={buildingConfig.rooms}
                onChange={(val) => setBuildingConfig({ ...buildingConfig, rooms: val || 1 })}
                disabled={isInitialized}
                className="w-full"
              />
            </div>
          </div>
          <p className="text-xs text-slate-400 mt-3">
            预计规模：{totalBuildings} 栋 × {buildingConfig.floors} 层 × {buildingConfig.rooms}{' '}
            单元 = {totalBuildings * buildingConfig.floors * buildingConfig.rooms} 个水表 +{' '}
            {sensorCount} 个水质传感器
          </p>
        </Card>

        {/* IoT-device 只读 Nacos 运行参数 */}
        <Card
          variant="outlined"
          title={
            <Space>
              <SettingOutlined className="text-primary-500" />
              <div>
                <div className="text-base font-semibold text-slate-800">IoT-device 运行参数</div>
                <div className="text-xs font-normal text-slate-400">
                  只读展示当前实例已加载的 Nacos 生效配置
                </div>
              </div>
            </Space>
          }
          extra={
            <Space size="small">
              <Tag icon={<CloudOutlined />} color="blue" className="m-0">
                Nacos 远端
              </Tag>
              <Tag className="m-0">只读</Tag>
              <Button
                size="small"
                icon={<ReloadOutlined spin={deviceConfigLoading} />}
                onClick={fetchDeviceConfig}
                disabled={deviceConfigLoading}
              >
                刷新配置
              </Button>
            </Space>
          }
          className="soft-card rounded-2xl"
        >
          {deviceConfigError ? (
            <Alert type="warning" showIcon title={deviceConfigError} />
          ) : deviceConfig ? (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    服务与上报
                  </h4>
                  <div className="grid grid-cols-2 gap-2.5">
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

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    虚拟管网压力模型
                  </h4>
                  <div className="grid grid-cols-2 gap-2.5">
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

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    行为参数
                  </h4>
                  <ConfigMetric
                    label="早八宿舍起床比例"
                    value={`${formatConfigNumber(deviceConfig.wakeUpDormRate * 100, 2)}%`}
                  />
                </div>
              </div>
              <Alert
                type="info"
                showIcon
                className="mt-4 rounded-xl"
                title="配置来源：Nacos 的 IoT-device.yml。请在 Nacos 控制台修改参数，待动态刷新后点击“刷新配置”查看生效值。"
              />
            </>
          ) : (
            <div className="text-sm text-slate-400 py-4 text-center">
              {deviceConfigLoading ? '正在读取 Nacos 配置...' : '尚未读取到 IoT-device 配置'}
            </div>
          )}
        </Card>

        {/* 初始化与重置 */}
        <Card
          variant="outlined"
          title={
            <div>
              <div className="text-base font-semibold text-slate-800">设备初始化与重置</div>
              <div className="text-xs font-normal text-slate-400 mt-0.5">
                首次使用请先创建设备；重置会清空设备和运行数据
              </div>
            </div>
          }
          extra={<Tag color="warning">高风险操作</Tag>}
          className="soft-card rounded-2xl"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Button
              size="large"
              type="primary"
              ghost
              icon={<DeploymentUnitOutlined />}
              disabled={loading || isInitialized}
              onClick={handleInit}
              className="!h-24 rounded-2xl flex flex-col items-center justify-center gap-1"
            >
              <span className="font-semibold">初始化设备</span>
              <span className="text-xs opacity-75">创建虚拟水表与传感器拓扑</span>
            </Button>

            <Button
              size="large"
              danger
              icon={<UndoOutlined />}
              disabled={loading || !isInitialized || isAnyTaskRunning}
              onClick={handleReset}
              className="!h-24 rounded-2xl flex flex-col items-center justify-center gap-1"
            >
              <span className="font-semibold">重置设备</span>
              <span className="text-xs opacity-75">
                {isAnyTaskRunning ? '请先停止运行中的设备任务' : '清除所有设备与运行数据'}
              </span>
            </Button>
          </div>
        </Card>

        {/* 水表与传感器控制（可折叠精细控制） */}
        <Collapse
          className="bg-transparent border-none space-y-4"
          items={[
            {
              key: 'meter',
              className: 'soft-card !rounded-2xl overflow-hidden',
              label: (
                <div className="flex items-center justify-between flex-wrap gap-3 pr-2">
                  <Space>
                    <div className="w-9 h-9 rounded-xl bg-primary-50 text-primary-500 flex items-center justify-center">
                      <Droplets className="w-4 h-4" />
                    </div>
                    <span className="font-semibold text-slate-800">水表控制</span>
                    <Tag color={isMetersRunning ? 'success' : 'default'} className="m-0">
                      {isMetersRunning ? '运行中' : '已停止'}
                    </Tag>
                  </Space>
                  <Space size="small" onClick={(e) => e.stopPropagation()}>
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
                      开启全部
                    </Button>
                    <Button
                      size="small"
                      icon={<PauseCircleOutlined />}
                      disabled={!isMetersRunning}
                      onClick={handleStopMeters}
                    >
                      停止全部
                    </Button>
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
                      全部下线
                    </Button>
                  </Space>
                </div>
              ),
              children: (
                <div className="pt-2 space-y-3">
                  <div className="text-xs font-medium text-slate-500">单台水表精细控制</div>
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
                  <Space className="w-full" size="small">
                    <Button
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
              ),
            },
            {
              key: 'sensor',
              className: 'soft-card !rounded-2xl overflow-hidden',
              label: (
                <div className="flex items-center justify-between flex-wrap gap-3 pr-2">
                  <Space>
                    <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                      <Activity className="w-4 h-4" />
                    </div>
                    <span className="font-semibold text-slate-800">水质传感器控制</span>
                    <Tag color={isSensorsRunning ? 'success' : 'default'} className="m-0">
                      {isSensorsRunning ? '运行中' : '已停止'}
                    </Tag>
                  </Space>
                  <Space size="small" onClick={(e) => e.stopPropagation()}>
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
                      开启全部
                    </Button>
                    <Button
                      size="small"
                      icon={<PauseCircleOutlined />}
                      disabled={!isSensorsRunning}
                      onClick={handleStopSensors}
                    >
                      停止全部
                    </Button>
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
                      全部下线
                    </Button>
                  </Space>
                </div>
              ),
              children: (
                <div className="pt-2 space-y-3">
                  <div className="text-xs font-medium text-slate-500">单台传感器精细控制</div>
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
                  <Space size="small">
                    <Button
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
              ),
            },
          ]}
        />

        {/* 阀门控制 */}
        <Card variant="outlined" className="soft-card rounded-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center text-lg"
                style={{
                  backgroundColor: isValvesOpen ? PALETTE.successSoft : PALETTE.warningSoft,
                  color: isValvesOpen ? PALETTE.success : PALETTE.warning,
                }}
              >
                <PoweroffOutlined />
              </div>
              <div>
                <div className="text-base font-semibold text-slate-800">总管网阀门控制</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  当前状态：{isValvesOpen ? '开启 · 供水正常' : '关闭 · 供水已暂停'}
                </div>
              </div>
            </div>
            <Button
              size="large"
              type={isValvesOpen ? 'default' : 'primary'}
              danger={isValvesOpen}
              icon={<PoweroffOutlined />}
              disabled={loading || !isInitialized}
              onClick={handleToggleValves}
            >
              {isValvesOpen ? '关闭所有阀门' : '开启所有阀门'}
            </Button>
          </div>
        </Card>

        {/* 模拟模式、时间与季节 */}
        <Card
          variant="outlined"
          title={<span className="text-base font-semibold text-slate-800">环境与工况模拟</span>}
          extra={
            <Tag color="blue" className="m-0">
              当前模式：
              {simMode === 'normal'
                ? '正常模式'
                : simMode === 'leaking'
                ? '漏水模拟'
                : simMode === 'burstPipe'
                ? '爆管模拟'
                : '演示模式'}
            </Tag>
          }
          className="soft-card rounded-2xl"
        >
          <div className="mb-6">
            <div className="text-xs font-medium text-slate-500 mb-2">模拟工况</div>
            <Segmented
              block
              size="large"
              value={simMode}
              disabled={loading}
              onChange={(val) => handleChangeMode(val as SimMode)}
              options={[
                { label: '正常模式', value: 'normal' },
                { label: '演示模式', value: 'shows' },
                { label: '漏水模拟', value: 'leaking' },
                { label: '爆管模拟', value: 'burstPipe' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-2">
                <span>模拟时间</span>
                <span className="text-sm font-semibold text-primary-600 font-mono">
                  {Math.floor(simTime / 3600)
                    .toString()
                    .padStart(2, '0')}
                  :
                  {Math.floor((simTime % 3600) / 60)
                    .toString()
                    .padStart(2, '0')}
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
              <Segmented
                block
                size="small"
                disabled={loading}
                value={
                  [0, 6, 12, 18, 24].includes(currentHourBucket) ? currentHourBucket : undefined
                }
                onChange={(val) => handleChangeTime(Number(val) * 3600)}
                options={[
                  { label: '凌晨 00:00', value: 0 },
                  { label: '早间 06:00', value: 6 },
                  { label: '正午 12:00', value: 12 },
                  { label: '傍晚 18:00', value: 18 },
                  { label: '深夜 24:00', value: 24 },
                ]}
              />
            </div>

            <div>
              <div className="text-xs font-medium text-slate-600 mb-2">模拟季节</div>
              <div className="pt-2">
                <Segmented
                  block
                  size="large"
                  value={simSeason}
                  disabled={loading}
                  onChange={(val) => handleChangeSeason(Number(val))}
                  options={[
                    { label: '春季', value: 1 },
                    { label: '夏季', value: 2 },
                    { label: '秋季', value: 3 },
                    { label: '冬季', value: 4 },
                  ]}
                />
              </div>
            </div>
          </div>
        </Card>
      </div>
    </AppLayout>
  )
}
