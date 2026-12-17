import { useState, useEffect } from 'react'
import { Card, Select, Button, Alert, Statistic, Space } from 'antd'
import { FileExcelOutlined, DownloadOutlined, SearchOutlined } from '@ant-design/icons'
import {
  iotApi,
  generateDeviceId,
  generateWaterQualitySensorId,
  getBuildingConfig,
} from '@/api/iot'
import AppLayout from '@/components/AppLayout'

export default function Reports() {
  const [selectedDevice, setSelectedDevice] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [devices, setDevices] = useState<string[]>([])

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const config = await getBuildingConfig()
        const allDevices: string[] = []

        const educationBuildings = config.educationStart + 2
        for (let b = config.educationStart; b <= educationBuildings && b <= config.totalBuildings; b++) {
          for (let floor = 1; floor <= config.floors; floor++) {
            for (let room = 1; room <= config.rooms; room++) {
              allDevices.push(generateDeviceId(1, b, floor, room))
            }
            allDevices.push(generateWaterQualitySensorId(1, b, floor))
          }
        }

        const experimentBuildings = config.experimentStart + 1
        for (let b = config.experimentStart; b <= experimentBuildings && b <= config.totalBuildings; b++) {
          for (let floor = 1; floor <= config.floors; floor++) {
            for (let room = 1; room <= config.rooms; room++) {
              allDevices.push(generateDeviceId(2, b, floor, room))
            }
            allDevices.push(generateWaterQualitySensorId(2, b, floor))
          }
        }

        for (let b = config.dormitoryStart; b <= config.totalBuildings; b++) {
          for (let floor = 1; floor <= config.floors; floor++) {
            for (let room = 1; room <= config.rooms; room++) {
              allDevices.push(generateDeviceId(3, b, floor, room))
            }
            allDevices.push(generateWaterQualitySensorId(3, b, floor))
          }
        }

        setDevices(allDevices)
      } catch (error) {
        console.error('获取楼宇配置失败:', error)
      }
    }
    fetchConfig()
  }, [])

  const handleExport = async () => {
    if (!selectedDevice) {
      setFeedback({ type: 'error', text: '请先选择目标设备' })
      return
    }

    setLoading(true)
    setFeedback(null)

    try {
      const blob = await iotApi.getDeviceData(selectedDevice)
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `device_${selectedDevice}_${new Date().toISOString().split('T')[0]}.xlsx`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)

      setFeedback({ type: 'success', text: `设备 ${selectedDevice} 历史数据报表导出成功` })
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : '导出失败，请选择其他设备',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <AppLayout>
      <div className="max-w-3xl mx-auto space-y-5">
        <Card variant="outlined" className="soft-card rounded-2xl">
          <div className="flex items-center justify-between flex-wrap gap-4 mb-6">
            <Space size="middle">
              <div className="w-11 h-11 rounded-xl bg-primary-50 text-primary-500 border border-primary-100 flex items-center justify-center text-xl">
                <FileExcelOutlined />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-800">设备历史数据导出</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  支持检索设备编码并导出 Excel（.xlsx）原始时序数据报表
                </p>
              </div>
            </Space>
            <Statistic title="可选设备总数" value={devices.length} suffix="台" />
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                选择或搜索设备编码
              </label>
              <Select
                showSearch
                size="large"
                className="w-full"
                placeholder="输入 9 位设备编码快速筛选..."
                suffix={<SearchOutlined />}
                value={selectedDevice || undefined}
                onChange={(val) => setSelectedDevice(val)}
                options={devices.map((code) => ({
                  value: code,
                  label: `${code} (${code.startsWith('1') ? '智能水表' : '水质传感器'})`,
                }))}
                filterOption={(input, option) =>
                  (option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                }
              />
            </div>

            <Button
              type="primary"
              size="large"
              block
              icon={<DownloadOutlined />}
              loading={loading}
              disabled={!selectedDevice}
              onClick={handleExport}
            >
              {loading ? '正在导出报表...' : '导出 Excel 数据报表'}
            </Button>

            {feedback && (
              <Alert type={feedback.type} title={feedback.text} showIcon className="rounded-xl" />
            )}
          </div>
        </Card>
      </div>
    </AppLayout>
  )
}
