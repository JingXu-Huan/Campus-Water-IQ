import { useState, useMemo } from 'react'
import { Segmented, Spin } from 'antd'
import { ArrowUpOutlined, ArrowDownOutlined } from '@ant-design/icons'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from 'recharts'
import { PALETTE } from '@/theme/themeConfig'

export interface TrendPoint {
  day: string
  current: number
  baseline: number
}

interface DashboardTrendCardProps {
  campusName: string
  data: TrendPoint[]
  totalUsage: number
  changePercent: number
  isPositiveChange: boolean
  predictedTomorrowUsage: number | null
  loading?: boolean
}

interface TooltipPayloadItem {
  dataKey?: string
  value?: number
  color?: string
  name?: string
}

function DualSeriesTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: TooltipPayloadItem[]
  label?: string
}) {
  if (!active || !payload || payload.length === 0) return null

  const currentItem = payload.find((p) => p.dataKey === 'current')
  const baselineItem = payload.find((p) => p.dataKey === 'baseline')
  const currentVal = Number(currentItem?.value ?? 0)
  const baselineVal = Number(baselineItem?.value ?? 0)
  const diff = currentVal - baselineVal

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-3 shadow-lg min-w-[196px]">
      <div className="text-xs font-semibold text-[#111827] pb-2 mb-2 border-b border-[#F3F4F6]">
        {label}用水对比
      </div>
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-[#4B5563]">
            <span
              className="w-2 h-2 rounded-full flex-shrink-0"
              style={{ backgroundColor: PALETTE.brand }}
            />
            当前校区实测
          </span>
          <span className="font-num font-semibold text-[#111827]">
            {currentVal.toFixed(1)} m³
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-[#4B5563]">
            <span
              className="w-2 h-2 rounded-full flex-shrink-0"
              style={{ backgroundColor: PALETTE.inkLine }}
            />
            基荷/其余均值
          </span>
          <span className="font-num font-semibold text-[#111827]">
            {baselineVal.toFixed(1)} m³
          </span>
        </div>
        <div className="pt-1.5 mt-1.5 border-t border-[#F3F4F6] flex items-center justify-between gap-4">
          <span className="text-[#6B7280]">差值</span>
          <span
            className="font-num font-semibold"
            style={{ color: diff >= 0 ? PALETTE.brand : PALETTE.successText }}
          >
            {diff >= 0 ? '+' : ''}
            {diff.toFixed(1)} m³
          </span>
        </div>
      </div>
    </div>
  )
}

export default function DashboardTrendCard({
  campusName,
  data,
  totalUsage,
  changePercent,
  isPositiveChange,
  predictedTomorrowUsage,
  loading = false,
}: DashboardTrendCardProps) {
  const [rangeMode, setRangeMode] = useState<'week' | 'compare'>('week')

  const chartData = useMemo(() => {
    if (rangeMode === 'week') return data
    return data.slice(-5)
  }, [data, rangeMode])

  const summary = useMemo(() => {
    const validCurrent = chartData.map((d) => d.current)
    const sum = validCurrent.reduce((acc, v) => acc + v, 0)
    const avg = validCurrent.length > 0 ? sum / validCurrent.length : 0
    const peak = validCurrent.length > 0 ? Math.max(...validCurrent) : 0
    const baselineSum = chartData.reduce((acc, d) => acc + d.baseline, 0)
    return { avg, peak, baselineSum }
  }, [chartData])

  const formatMetric = (num: number): string =>
    num >= 1000
      ? num.toLocaleString('zh-CN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : num.toFixed(1)

  return (
    <div className="tray-shell h-full flex flex-col justify-between">
      <div className="tray-inner-card p-6 flex-1 flex flex-col justify-between">
        {/* 顶部标题、主数值与对齐到主数值中心线的图例+控件 */}
        <div>
          <div className="text-sm font-medium text-[#6B7280] mb-2">
            {campusName} · 近 7 日用水趋势对比
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            {/* 左侧主数值 + 绿色涨幅徽标 */}
            <div className="flex items-center gap-3">
              <div className="font-num text-[32px] font-semibold text-[#111827] tracking-tight leading-none">
                {formatMetric(totalUsage)}
                <span className="text-sm font-medium text-[#6B7280] ml-1.5">m³</span>
              </div>
              <span
                className="font-num inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full"
                style={{
                  color: PALETTE.successText,
                  backgroundColor: PALETTE.successSoft,
                }}
              >
                {isPositiveChange ? (
                  <ArrowUpOutlined style={{ fontSize: 10 }} />
                ) : (
                  <ArrowDownOutlined style={{ fontSize: 10 }} />
                )}
                <span>{changePercent.toFixed(1)}%</span>
              </span>
            </div>

            {/* 右侧图例与视图控件：垂直居中对齐主数值中心线 */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-4 text-xs text-[#4B5563]">
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: PALETTE.inkLine }}
                  />
                  <span>基荷对照</span>
                </span>
                <span className="inline-flex items-center gap-2 font-medium text-[#111827]">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: PALETTE.brand }}
                  />
                  <span>{campusName}</span>
                </span>
              </div>

              <Segmented
                value={rangeMode}
                onChange={(v) => setRangeMode(v as 'week' | 'compare')}
                options={[
                  { label: '近 7 日', value: 'week' },
                  { label: '近 5 日', value: 'compare' },
                ]}
              />
            </div>
          </div>

          {/* 趋势折线图区域：浅色虚线网格 + 黑线对照 + 主强调色重点线 */}
          <div className="h-[268px] w-full">
            {loading ? (
              <div className="h-full flex items-center justify-center">
                <Spin />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="4 4" stroke="#E5E7EB" vertical={false} />
                  <XAxis
                    dataKey="day"
                    padding={{ left: 16, right: 16 }}
                    tick={{
                      fontSize: 12,
                      fill: '#6B7280',
                      fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{
                      fontSize: 12,
                      fill: '#6B7280',
                      fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                    }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  <RechartsTooltip content={<DualSeriesTooltip />} />
                  <Line
                    type="monotone"
                    dataKey="baseline"
                    name="基荷对照"
                    stroke={PALETTE.inkLine}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    activeDot={{ r: 4, fill: PALETTE.inkLine, stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="current"
                    name={campusName}
                    stroke={PALETTE.brand}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#FFFFFF', stroke: PALETTE.brand, strokeWidth: 2 }}
                    isAnimationActive={false}
                    activeDot={{ r: 5.5, fill: PALETTE.brand, stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* 底部三项摘要：共用内边距网格 + 等宽数字 */}
        <div className="mt-5 pt-4 border-t border-[#F3F4F6] grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <div className="text-xs text-[#6B7280] mb-1">周期日均用水</div>
            <div className="font-num text-base font-semibold text-[#111827]">
              {formatMetric(summary.avg)} <span className="text-xs font-normal text-[#6B7280]">m³</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[#6B7280] mb-1">单日最高峰值</div>
            <div className="font-num text-base font-semibold text-[#111827]">
              {formatMetric(summary.peak)} <span className="text-xs font-normal text-[#6B7280]">m³</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[#6B7280] mb-1">明日 AI 预测</div>
            <div className="font-num text-base font-semibold text-[#2A6F8E]">
              {predictedTomorrowUsage !== null ? (
                <>
                  {formatMetric(predictedTomorrowUsage)}{' '}
                  <span className="text-xs font-normal text-[#6B7280]">m³</span>
                </>
              ) : (
                <span className="text-sm font-medium text-[#6B7280]">历史数据积累中</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 底托细条补充：与右侧构成卡底托对齐同一高度 */}
      <div className="px-3 pt-2.5 pb-1 min-h-[32px] flex items-center justify-between text-xs text-[#6B7280]">
        <span className="truncate">实线重点标记当前监测校区，黑线代表其余校区参考均值</span>
        <span className="font-num flex-shrink-0 ml-2">单位：m³</span>
      </div>
    </div>
  )
}
