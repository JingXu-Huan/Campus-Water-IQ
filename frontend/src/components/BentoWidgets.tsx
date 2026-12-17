import { useState, useMemo } from 'react'
import { Button, Tooltip } from 'antd'
import {
  AlertOutlined,
  BulbOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  ReloadOutlined,
  RobotOutlined,
} from '@ant-design/icons'
import type { CampusWarning } from '@/api/repair'
import ElasticSegmented from './ElasticSegmented'
import { PALETTE } from '@/theme/themeConfig'

export interface TrendPoint {
  day: string
  current: number
  baseline: number
}

export interface CompositionItem {
  name: string
  value: number
}

export interface CampusSwingData {
  school_1: number | null
  school_2: number | null
  school_3: number | null
}

function formatMetric(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(2)}k`
  }
  return value.toFixed(1)
}

/* ==================== 1. 左上：用水分区垂直气泡图 ==================== */
export function BentoZonesCard({
  todayUsage,
  changePct,
  isPositive,
  regionData,
  unNormalUsage,
  compact = false,
}: {
  todayUsage: number
  changePct: number
  isPositive: boolean
  regionData: CompositionItem[]
  unNormalUsage: number
  compact?: boolean
}) {
  const zones = useMemo(() => {
    const base = [
      { key: '宿舍楼', short: '宿舍' },
      { key: '实验楼', short: '实验' },
      { key: '教学楼', short: '教学' },
    ]
    const items = base.map((z) => {
      const found = regionData.find((r) => r.name === z.key)
      return {
        label: z.short,
        full: z.key,
        pct: found && Number.isFinite(found.value) ? Number(found.value.toFixed(1)) : 0,
      }
    })
    const nightPct =
      todayUsage > 0 ? Math.min(100, Number(((unNormalUsage / todayUsage) * 100).toFixed(1))) : 0
    items.push({ label: '夜间', full: '夜间基荷', pct: nightPct })

    const maxPct = Math.max(...items.map((i) => i.pct), 1)
    const peakVal = Math.max(...items.map((i) => i.pct))
    return items.map((item) => ({
      ...item,
      isTop: item.pct > 0 && item.pct === peakVal,
      heightPct:
        item.pct > 0
          ? Math.max(24, Math.min(86, Math.round((item.pct / maxPct) * 76) + 12))
          : 24,
    }))
  }, [regionData, todayUsage, unNormalUsage])

  if (compact) {
    return (
      <div className="bento-card h-full overflow-hidden p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#111827] truncate">校园分区监测</div>
          <span
            className="font-num text-[11px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0"
            style={{
              backgroundColor: PALETTE.brandSoft,
              color: PALETTE.brand,
            }}
          >
            {isPositive ? '+' : '-'}
            {changePct.toFixed(1)}%
          </span>
        </div>

        <div className="flex items-baseline gap-2">
          <span className="font-num text-[26px] font-semibold text-[#111827] tracking-tight leading-none">
            {formatMetric(todayUsage)}
          </span>
          <span className="text-xs font-medium text-[#64748B]">m³</span>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {zones.map((zone) => (
            <div
              key={zone.full}
              className={`px-1.5 py-1 rounded-lg text-center ${
                zone.isTop ? 'bg-[#EEF4FD] text-[#2568D4]' : 'bg-[#F8FAFC] text-[#475569]'
              }`}
            >
              <div className="text-[10px] leading-none truncate">{zone.label}</div>
              <div className="font-num text-[11px] font-semibold mt-0.5 leading-none">
                {zone.pct.toFixed(0)}%
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="bento-card h-full overflow-hidden p-5 flex flex-col justify-between">
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#111827]">校园分区监测</div>
          <span className="font-num text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569]">
            4 区
          </span>
        </div>

        <div className="mt-4 flex items-baseline gap-2.5">
          <span className="font-num text-[32px] font-semibold text-[#111827] tracking-tight leading-none">
            {formatMetric(todayUsage)}
          </span>
          <span className="text-xs font-medium text-[#64748B]">m³</span>
          <span
            className="font-num text-[11px] font-semibold px-2 py-0.5 rounded-full"
            style={{
              backgroundColor: PALETTE.brandSoft,
              color: PALETTE.brand,
            }}
          >
            {isPositive ? '+' : '-'}
            {changePct.toFixed(1)}%
          </span>
        </div>

        {/* 垂直茎秆图：仅最高负荷区使用主题蓝，其余灰阶收拢 */}
        <div className="mt-4 flex-1 min-h-[112px] px-1 flex items-end justify-between gap-2 relative">
          <div className="absolute inset-x-0 bottom-6 border-b border-dashed border-[#E2E8F0] pointer-events-none" />
          <div className="absolute inset-x-0 bottom-20 border-b border-dashed border-[#F1F5F9] pointer-events-none" />

          {zones.map((zone) => (
            <Tooltip key={zone.full} title={`${zone.full}：${zone.pct}%`}>
              <div className="flex-1 h-full flex flex-col items-center justify-end relative group cursor-default">
                <div
                  className="w-full flex flex-col items-center justify-end transition-all"
                  style={{ height: `${zone.heightPct}%` }}
                >
                  <div
                    className={`font-num px-2 py-1 rounded-[10px] text-[10px] font-semibold whitespace-nowrap mb-1.5 transition-transform group-hover:-translate-y-0.5 ${
                      zone.isTop
                        ? 'bg-[#2568D4] text-white shadow-xs'
                        : 'bg-[#F1F5F9] text-[#334155] border border-[#E2E8F0]'
                    }`}
                  >
                    {zone.label} {zone.pct.toFixed(0)}%
                  </div>
                  <div
                    className="w-2.5 h-2.5 rounded-full border-2 border-white flex-shrink-0"
                    style={{ backgroundColor: zone.isTop ? PALETTE.brand : '#94A3B8' }}
                  />
                  <div
                    className="w-[2px] flex-1 transition-colors"
                    style={{ backgroundColor: zone.isTop ? '#93B8F2' : '#E2E8F0' }}
                  />
                </div>
                <div className="text-[11px] text-[#64748B] mt-2 font-medium">{zone.label}</div>
              </div>
            </Tooltip>
          ))}
        </div>
      </div>

      {/* 底部清爽浅灰汇总条 */}
      <div className="mt-4 px-3.5 py-2.5 rounded-[14px] bg-[#F8FAFC] border border-[#E5E9F0] flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[#2568D4] flex-shrink-0" />
          <span className="font-num font-semibold text-[#111827] truncate">
            {formatMetric(todayUsage)} m³ · 100%
          </span>
        </div>
        <span className="text-[11px] text-[#64748B] flex-shrink-0">今日累计</span>
      </div>
    </div>
  )
}

/* ==================== 2. 左下：用水结构构成（蓝色单色阶 + 灰阶） ==================== */
const BLUE_SCALE = ['#2568D4', '#6096E6', '#94A3B8', '#CBD5E1']

export function BentoBreakdownCard({
  regionData,
  campusData,
  referenceUsage,
  compact = false,
}: {
  regionData: CompositionItem[]
  campusData: CompositionItem[]
  referenceUsage: number
  compact?: boolean
}) {
  const [dim, setDim] = useState<'region' | 'campus'>('region')

  const items = useMemo(() => {
    const src = dim === 'region' ? regionData : campusData
    return [...src]
      .map((item) => ({
        ...item,
        value: Number.isFinite(item.value) ? item.value : 0,
      }))
      .sort((a, b) => b.value - a.value)
  }, [dim, regionData, campusData])

  const totalPct = useMemo(
    () => items.reduce((sum, item) => sum + (Number.isFinite(item.value) ? item.value : 0), 0),
    [items]
  )

  if (compact) {
    return (
      <div className="bento-card h-full overflow-hidden p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#111827] truncate">用水结构构成</div>
          <ElasticSegmented
            size="sm"
            value={dim}
            onChange={setDim}
            options={[
              { value: 'region', label: '区域' },
              { value: 'campus', label: '校区' },
            ]}
          />
        </div>

        <div className="h-2.5 rounded-full bg-[#F1F5F9] p-0.5 flex gap-1 overflow-hidden">
          {totalPct > 0 ? (
            items.map((item, idx) => {
              const width = Math.max(6, (item.value / totalPct) * 100)
              return (
                <div
                  key={item.name}
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${width}%`,
                    backgroundColor: BLUE_SCALE[idx % BLUE_SCALE.length],
                  }}
                />
              )
            })
          ) : (
            <div className="h-full w-full rounded-full bg-[#E2E8F0]" />
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          {items.slice(0, 3).map((item, idx) => (
            <div key={item.name} className="flex items-center gap-1 min-w-0">
              <span
                className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: BLUE_SCALE[idx % BLUE_SCALE.length] }}
              />
              <span className="text-[#475569] truncate">{item.name.replace('校区', '')}</span>
              <span className="font-num font-semibold text-[#111827]">
                {item.value.toFixed(0)}%
              </span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="bento-card h-full p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#111827]">用水结构构成</div>
          <ElasticSegmented
            size="sm"
            value={dim}
            onChange={setDim}
            options={[
              { value: 'region', label: '区域' },
              { value: 'campus', label: '校区' },
            ]}
          />
        </div>

        <div className="mt-3 font-num text-[28px] font-semibold text-[#111827] leading-tight">
          {totalPct > 0 ? `${totalPct.toFixed(0)}%` : '--'}
          <span className="text-xs font-normal text-[#64748B] ml-1.5 font-sans">占比汇总</span>
        </div>

        {/* 蓝灰阶梯进度条 */}
        <div className="mt-3 mb-4 h-3 rounded-full bg-[#F1F5F9] p-0.5 flex gap-1 overflow-hidden">
          {totalPct > 0 ? (
            items.map((item, idx) => {
              const width = Math.max(6, (item.value / totalPct) * 100)
              return (
                <div
                  key={item.name}
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${width}%`,
                    backgroundColor: BLUE_SCALE[idx % BLUE_SCALE.length],
                  }}
                />
              )
            })
          ) : (
            <div className="h-full w-full rounded-full bg-[#E2E8F0]" />
          )}
        </div>

        {/* 对齐的等宽明细列表 */}
        <div className="divide-y divide-[#F1F5F9]">
          {items.map((item, idx) => {
            const est = referenceUsage > 0 ? (referenceUsage * item.value) / 100 : 0
            return (
              <div key={item.name} className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: BLUE_SCALE[idx % BLUE_SCALE.length] }}
                  />
                  <span className="font-medium text-[#334155] truncate">{item.name}</span>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  <span className="font-num text-[#64748B] w-16 text-right">
                    {est > 0 ? `${est.toFixed(1)}m³` : '--'}
                  </span>
                  <span className="font-num font-semibold text-[#111827] w-12 text-right">
                    {item.value.toFixed(1)}%
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/* ==================== 3. 中心顶部：近 7 日胶囊柱状趋势图 ==================== */
export function BentoTrendCapsuleCard({
  campusName,
  data,
  totalUsage,
  compact = false,
  narrow = false,
}: {
  campusName: string
  data: TrendPoint[]
  totalUsage: number
  compact?: boolean
  narrow?: boolean
}) {
  const [range, setRange] = useState<'7d' | '5d'>('7d')
  const [activeIdx, setActiveIdx] = useState<number>(2)

  const visibleData = useMemo(
    () => (range === '7d' ? data : data.slice(-5)),
    [data, range]
  )

  const safeActiveIdx = Math.min(activeIdx, Math.max(0, visibleData.length - 1))
  const activePoint = visibleData[safeActiveIdx] ?? { day: '--', current: 0, baseline: 0 }
  const maxVal = Math.max(...visibleData.map((d) => Math.max(d.current, d.baseline)), 1)

  if (compact) {
    return (
      <div className="bento-card h-full overflow-hidden p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#111827] truncate">
            {campusName} · 用水趋势
          </div>
          <ElasticSegmented
            size="sm"
            value={range}
            onChange={setRange}
            optionClassName="font-num px-2.5 py-0.5 text-[11px]"
            options={[
              { value: '7d', label: '7日' },
              { value: '5d', label: '5日' },
            ]}
          />
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="flex items-baseline gap-1 flex-shrink-0">
            <span className="font-num text-[26px] font-semibold text-[#111827] leading-none">
              {formatMetric(totalUsage)}
            </span>
            <span className="text-xs text-[#64748B]">m³</span>
          </div>

          <div className="flex items-end gap-1.5 h-12 flex-1 max-w-[260px]">
            {visibleData.map((point, idx) => {
              const isSelected = idx === safeActiveIdx
              const ratio = point.current > 0 ? Math.max(0.24, point.current / maxVal) : 0.34
              return (
                <button
                  key={point.day}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  title={`${point.day}: ${point.current.toFixed(1)} m³`}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-0.5 focus:outline-none"
                >
                  <div
                    className={`w-full rounded-full transition-colors ${
                      isSelected ? 'bg-[#2568D4]' : 'bg-[#CBD5E1] hover:bg-[#93B8F2]'
                    }`}
                    style={{ height: `${Math.round(ratio * 100)}%` }}
                  />
                </button>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`bento-card h-full overflow-hidden ${narrow ? 'p-4' : 'p-6'} flex flex-col justify-between`}>
      <div className="flex items-center justify-between gap-2">
        <div className={`${narrow ? 'text-sm' : 'text-base'} font-semibold text-[#111827] truncate`}>
          {narrow ? `${campusName.replace('校区', '')} · 用水趋势` : `${campusName} · 用水趋势与基荷对照`}
        </div>

        <ElasticSegmented
          size="sm"
          value={range}
          onChange={setRange}
          optionClassName={`font-num ${narrow ? 'px-2 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'}`}
          options={[
            { value: '7d', label: '7日' },
            { value: '5d', label: '5日' },
          ]}
        />
      </div>

      {/* 主数值 + 浅蓝聚焦提示条 + 简洁图例 */}
      {narrow ? (
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="font-num text-[24px] font-semibold text-[#111827] leading-none flex-shrink-0">
            {formatMetric(totalUsage)}
            <span className="text-[11px] font-medium text-[#64748B] ml-1">m³</span>
          </div>
          <div className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EEF4FD] border border-[#D4E4FA] text-[#2568D4] text-[11px] font-semibold truncate">
            <span className="font-num truncate">
              {activePoint.day} · {activePoint.current.toFixed(1)}
            </span>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="font-num text-[32px] font-semibold text-[#111827] leading-none">
              {formatMetric(totalUsage)}
              <span className="text-xs font-medium text-[#64748B] ml-1.5">m³</span>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEF4FD] border border-[#D4E4FA] text-[#2568D4] text-xs font-semibold">
              <span className="font-num">
                {activePoint.day} · 实测 {activePoint.current.toFixed(1)} m³
              </span>
              <span className="text-[#64748B] font-normal font-num">
                (均值 {activePoint.baseline.toFixed(1)})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2568D4]" />
              <span>选中实测</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
              <span>其余周期</span>
            </span>
          </div>
        </div>
      )}

      {/* 7 天胶囊柱状区 */}
      <div className={`${narrow ? 'mt-3 min-h-[104px] gap-1.5' : 'mt-4 min-h-[132px] gap-3'} flex-1 pt-2 flex items-end justify-between relative`}>
        <div className="absolute inset-x-0 bottom-8 border-b border-dashed border-[#E2E8F0] pointer-events-none" />
        <div className="absolute inset-x-0 bottom-20 border-b border-dashed border-[#F1F5F9] pointer-events-none" />

        {visibleData.map((point, idx) => {
          const isSelected = idx === safeActiveIdx
          const ratio = point.current > 0 ? Math.max(0.22, point.current / maxVal) : 0.34
          const barHeightPct = Math.round(ratio * 100)

          return (
            <button
              key={point.day}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className="flex-1 min-w-0 h-full flex flex-col items-center justify-end group focus:outline-none"
            >
              <div className="w-full max-w-[54px] flex-1 flex flex-col items-center justify-end">
                <div
                  className="w-full flex flex-col items-center justify-end gap-1 transition-all duration-300"
                  style={{ height: `${barHeightPct}%` }}
                >
                  <div
                    className={`w-full ${narrow ? 'h-2' : 'h-3'} rounded-full transition-colors ${
                      isSelected
                        ? 'bg-[#93B8F2]'
                        : 'bg-[#DCE3EE] group-hover:bg-[#BFD6F7]'
                    }`}
                  />
                  <div
                    className={`w-full flex-1 ${narrow ? 'rounded-[10px] pb-1' : 'rounded-[14px] pb-2'} transition-colors flex items-end justify-center ${
                      isSelected
                        ? 'bg-[#2568D4] text-white'
                        : 'bg-[#EDF1F7] text-[#64748B] group-hover:bg-[#E2E8F0]'
                    }`}
                  >
                    <span className="font-num text-[10px] font-semibold">
                      {point.current.toFixed(0)}
                    </span>
                  </div>
                </div>
              </div>
              <span
                className={`mt-1.5 ${narrow ? 'text-[11px]' : 'text-xs'} font-medium transition-colors ${
                  isSelected ? 'text-[#2568D4] font-semibold' : 'text-[#64748B]'
                }`}
              >
                {narrow ? point.day.replace('周', '') : point.day}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ==================== 4. 中心中左：本月用水限额进度 ==================== */
export function BentoQuotaCard({
  monthUsage,
  lastMonthSameDay,
  changePct,
  isPositive,
  compact = true,
}: {
  monthUsage: number
  lastMonthSameDay: number
  changePct: number
  isPositive: boolean
  compact?: boolean
}) {
  const ratio =
    lastMonthSameDay > 0
      ? Math.min(100, Math.max(8, Math.round((monthUsage / lastMonthSameDay) * 100)))
      : monthUsage > 0
      ? 62
      : 16

  return (
    <div className="bento-card h-full p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold text-[#111827]">本月用水限额进度</div>
        <span className="font-num text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#EEF4FD] text-[#2568D4]">
          {isPositive ? '+' : '-'}
          {changePct.toFixed(1)}%
        </span>
      </div>

      {!compact && (
        <div className="my-4">
          <div className="font-num text-[32px] font-semibold text-[#111827] leading-none">
            {formatMetric(monthUsage)}
            <span className="text-xs font-medium text-[#64748B] ml-1.5">m³</span>
          </div>
          <div className="text-xs text-[#64748B] mt-1.5">
            当月累计额度占比进度 · <span className="font-num font-semibold text-[#2568D4]">{ratio}%</span>
          </div>
        </div>
      )}

      <div className={compact ? 'mt-5' : ''}>
        <div className="h-3 w-full rounded-full bg-[#EDF1F7] p-0.5 relative">
          <div
            className="h-full rounded-full bg-[#2568D4] transition-all"
            style={{ width: `${ratio}%` }}
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between text-xs">
          <span className="font-num font-semibold text-[#111827]">
            {formatMetric(monthUsage)} m³
          </span>
          <span className="font-num text-[#64748B]">
            同期 {lastMonthSameDay > 0 ? `${formatMetric(lastMonthSameDay)} m³` : '参考积累中'}
          </span>
        </div>
      </div>
    </div>
  )
}

/* ==================== 5. 中心中右：校区波动频谱卡 ==================== */
const SPECTRUM_HEIGHTS = [38, 62, 48, 82, 54, 72, 92, 65, 86, 44, 76, 58, 90, 68, 46, 78, 52, 64]

export function BentoSwingSpectrumCard({
  campusSchoolId,
  waterSwings,
  compact = true,
}: {
  campusSchoolId: number
  waterSwings: CampusSwingData | null
  compact?: boolean
}) {
  const currentSwing =
    campusSchoolId === 1
      ? waterSwings?.school_1
      : campusSchoolId === 2
      ? waterSwings?.school_2
      : waterSwings?.school_3

  return (
    <div className="bento-card h-full p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold text-[#111827]">校区用水波动指数</div>
        <span className="font-num text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#475569]">
          平稳态
        </span>
      </div>

      <div className={`${compact ? 'mt-5' : 'mt-6 flex-1 items-center'} flex items-end justify-between gap-4`}>
        <div className="flex items-baseline gap-1.5">
          <span className={`font-num ${compact ? 'text-[28px]' : 'text-[34px]'} font-semibold text-[#111827] leading-none`}>
            {currentSwing !== null && currentSwing !== undefined ? currentSwing.toFixed(1) : '--'}
          </span>
          <span className="text-xs text-[#64748B]">idx</span>
        </div>

        <div className={`flex items-end gap-1 ${compact ? 'h-10' : 'h-20'}`} aria-label="波动频谱条">
          {SPECTRUM_HEIGHTS.map((h, i) => (
            <span
              key={i}
              className="w-[3px] rounded-full"
              style={{
                height: `${h}%`,
                backgroundColor: i % 4 === 2 ? PALETTE.brand : '#CBD5E1',
              }}
            />
          ))}
        </div>
      </div>

      {!compact && (
        <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-xs text-[#64748B]">
          <span>日内负荷离散度</span>
          <span className="font-num font-medium text-[#111827]">18 段实时采样</span>
        </div>
      )}
    </div>
  )
}

/* ==================== 6. 中心左下：深海蓝三校区对比主卡 ==================== */
export function BentoDarkCampusCard({
  campusRate,
  deviceCount,
  onlineRatePct,
  offlineCount,
  compact = false,
}: {
  campusRate: CompositionItem[]
  deviceCount: number
  onlineRatePct: number
  offlineCount: number
  compact?: boolean
}) {
  const [mode, setMode] = useState<'rate' | 'health'>('rate')

  const bars = useMemo(() => {
    const names = ['花园', '龙子湖', '江淮']
    return names.map((short, idx) => {
      const found = campusRate.find((c) => c.name.includes(short))
      const val = found && Number.isFinite(found.value) ? found.value : 0
      return {
        short,
        primary: val > 0 ? Math.max(24, Math.min(96, Math.round(val * 1.4))) : 36 + idx * 14,
        secondary: val > 0 ? Math.max(18, Math.min(84, Math.round(val * 1.1))) : 28 + idx * 10,
        raw: val,
      }
    })
  }, [campusRate])

  if (compact) {
    return (
      <div className="bento-dark-card h-full p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-white truncate">三校区设备与占比</div>
          <ElasticSegmented
            size="sm"
            tone="dark"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'rate', label: '占比' },
              { value: 'health', label: '节点' },
            ]}
          />
        </div>

        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="font-num text-xl font-semibold text-white leading-none">
              {deviceCount} <span className="text-xs font-normal text-[#94A3B8]">台</span>
            </div>
            <div className="font-num text-[11px] text-[#60A5FA] mt-1">
              在线 {onlineRatePct.toFixed(1)}% · 离线 {offlineCount}
            </div>
          </div>

          <div className="flex items-end gap-2.5 h-10">
            {bars.map((b) => (
              <div key={b.short} className="flex items-end gap-0.5 h-full">
                <div
                  className="w-2 rounded-full bg-[#3B82F6]"
                  style={{ height: `${b.primary}%` }}
                />
                <div
                  className="w-2 rounded-full bg-[#475569]"
                  style={{ height: `${b.secondary}%` }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="bento-dark-card h-full p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold text-white">三校区设备与占比</div>
        <ElasticSegmented
          size="sm"
          tone="dark"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'rate', label: '占比' },
            { value: 'health', label: '节点' },
          ]}
        />
      </div>

      {/* 蓝色柱状组 */}
      <div className="my-3 flex-1 min-h-[84px] flex items-end justify-around gap-4 px-2">
        {bars.map((b) => (
          <Tooltip key={b.short} title={`${b.short}校区：${b.raw.toFixed(1)}%`}>
            <div className="flex flex-col items-center gap-1.5 h-full justify-end">
              <div className="flex items-end gap-1.5 h-16">
                <div
                  className="w-3 rounded-full bg-[#3B82F6] transition-all"
                  style={{ height: `${b.primary}%` }}
                />
                <div
                  className="w-3 rounded-full bg-[#475569] transition-all"
                  style={{ height: `${b.secondary}%` }}
                />
              </div>
              <span className="text-[11px] text-[#94A3B8]">{b.short}</span>
            </div>
          </Tooltip>
        ))}
      </div>

      {/* 底部等宽读数 */}
      <div className="pt-3 border-t border-[#1E3556] grid grid-cols-2 gap-4">
        <div>
          <div className="font-num text-xl font-semibold text-white">
            {deviceCount} <span className="text-xs font-normal text-[#94A3B8]">台</span>
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">当前在线设备</div>
        </div>
        <div>
          <div className="font-num text-xl font-semibold text-[#60A5FA]">
            {onlineRatePct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">
            在线率 · 离线 <span className="font-num">{offlineCount}</span> 台
          </div>
        </div>
      </div>
    </div>
  )
}

/* ==================== 7. 中心右下：半圆弧设备健康度仪表（主题蓝） ==================== */
export function BentoReadinessGaugeCard({
  healthyScore,
  onlineRatePct,
  unNormalUsage,
  compact = false,
}: {
  healthyScore: number
  onlineRatePct: number
  unNormalUsage: number
  compact?: boolean
}) {
  const clamped = Math.max(0, Math.min(100, healthyScore))
  const radius = 64
  const circumference = Math.PI * radius
  const dashOffset = circumference * (1 - clamped / 100)

  if (compact) {
    return (
      <div className="bento-card h-full overflow-hidden p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#111827] truncate">设备健康就绪度</div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF4FD] text-[#2568D4] text-[10px] font-medium flex-shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#2568D4]" />
            巡检中
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <span className="font-num text-[26px] font-semibold text-[#111827] leading-none">
            {clamped.toFixed(0)}%
          </span>
          <span className="font-num text-[11px] text-[#64748B]">
            在线 {onlineRatePct.toFixed(1)}% · 异常 {unNormalUsage.toFixed(1)}m³
          </span>
        </div>

        <div className="h-2 w-full rounded-full bg-[#EDF1F7] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#2568D4] transition-all"
            style={{ width: `${clamped}%` }}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="bento-card h-full p-5 flex flex-col justify-between">
      <div>
        <div className="text-sm font-semibold text-[#111827]">设备健康就绪度</div>

        {/* 180° 半圆弧 SVG 仪表 */}
        <div className="mt-3 flex flex-col items-center">
          <div className="relative w-[148px] h-[82px] flex items-end justify-center">
            <svg viewBox="0 0 160 92" className="w-full h-full overflow-visible">
              <path
                d="M 16 80 A 64 64 0 0 1 144 80"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d="M 16 80 A 64 64 0 0 1 144 80"
                fill="none"
                stroke={PALETTE.brand}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="absolute bottom-1 text-center">
              <div className="font-num text-[26px] font-semibold text-[#111827] leading-none">
                {clamped.toFixed(0)}%
              </div>
              <div className="text-[11px] text-[#64748B] mt-1">综合健康分</div>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#64748B]">实时设备在线率</span>
            <span className="font-num font-semibold text-[#111827]">
              {onlineRatePct.toFixed(1)}%
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#64748B]">夜间异常用水</span>
            <span className="font-num font-semibold text-[#111827]">
              {unNormalUsage.toFixed(1)} m³
            </span>
          </div>
        </div>
      </div>

      {/* 底部巡检守护条 */}
      <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#64748B]">管网保护</span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF4FD] text-[#2568D4] text-[11px] font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-[#2568D4]" />
          自动巡检 · 运行中
        </span>
      </div>
    </div>
  )
}

/* ==================== 8. 右上：浅蓝雾面 AI 预测与调度卡 ==================== */
export function BentoForecastWarmCard({
  campusName,
  predictedTomorrowUsage,
  weatherText,
  waterSuggestion,
  loading,
  onRefresh,
  onOpenAi,
  compact = false,
}: {
  campusName: string
  predictedTomorrowUsage: number | null
  weatherText: string | null
  waterSuggestion: string | null
  loading: boolean
  onRefresh: () => void
  onOpenAi: () => void
  compact?: boolean
}) {
  const insight =
    waterSuggestion && !waterSuggestion.includes('余额不足')
      ? waterSuggestion.replace(/^节水建议[:：]\s*/, '')
      : '保持管网夜巡，结合天气波动优化加压时段。'

  if (compact) {
    return (
      <div className="bento-warm-card h-full p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#111827] truncate">明日 AI 预测</div>
          <span className="font-num text-[10px] font-medium px-2 py-0.5 rounded-full bg-white text-[#475569] border border-[#DCE6F5] truncate">
            {weatherText || campusName}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="font-num text-[22px] font-semibold text-[#111827] leading-tight truncate">
            {predictedTomorrowUsage !== null ? (
              <>
                {formatMetric(predictedTomorrowUsage)}
                <span className="text-xs font-normal text-[#64748B] ml-1">m³</span>
              </>
            ) : (
              <span className="text-xs text-[#64748B] font-sans">数据积累中</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <Button
              size="small"
              shape="circle"
              icon={<ReloadOutlined spin={loading} />}
              onClick={onRefresh}
              disabled={loading}
              className="bg-white border-[#D4E4FA] text-[#475569] hover:text-[#2568D4]"
            />
            <Button
              size="small"
              type="primary"
              shape="circle"
              icon={<RobotOutlined />}
              onClick={onOpenAi}
              className="bg-[#2568D4] border-[#2568D4] text-white"
            />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="bento-warm-card h-full p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#111827]">明日 AI 预测</div>
          <span className="font-num text-[11px] font-medium px-2.5 py-1 rounded-full bg-white text-[#475569] border border-[#DCE6F5]">
            {weatherText || campusName}
          </span>
        </div>

        {/* 内嵌纯白卡片 */}
        <div className="mt-4 p-4 rounded-[16px] bg-white border border-[#E2ECFB]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs text-[#64748B]">预测明日总用水</span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EEF4FD] text-[#2568D4]">
              {predictedTomorrowUsage !== null ? '模型就绪' : '数据积累中'}
            </span>
          </div>

          <div className="font-num text-[28px] font-semibold text-[#111827] leading-tight">
            {predictedTomorrowUsage !== null ? (
              <>
                {formatMetric(predictedTomorrowUsage)}
                <span className="text-xs font-normal text-[#64748B] ml-1.5">m³</span>
              </>
            ) : (
              <span className="text-base text-[#64748B] font-sans">需积累 7 天历史数据</span>
            )}
          </div>

          <div className="mt-3 h-1.5 w-full rounded-full bg-[#EDF1F7] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#2568D4]"
              style={{ width: predictedTomorrowUsage !== null ? '78%' : '28%' }}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="flex items-start gap-1.5 text-[11px] text-[#475569] min-w-0">
          <BulbOutlined className="mt-0.5 flex-shrink-0 text-[#2568D4]" />
          <span className="line-clamp-2 leading-relaxed">{insight}</span>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <Tooltip title="刷新数据">
            <Button
              shape="circle"
              icon={<ReloadOutlined spin={loading} />}
              onClick={onRefresh}
              disabled={loading}
              className="bg-white border-[#D4E4FA] text-[#475569] hover:text-[#2568D4]"
            />
          </Tooltip>
          <Tooltip title="打开 AI 用水助手">
            <Button
              type="primary"
              shape="circle"
              icon={<RobotOutlined />}
              onClick={onOpenAi}
              className="bg-[#2568D4] border-[#2568D4] text-white"
            />
          </Tooltip>
        </div>
      </div>
    </div>
  )
}

/* ==================== 9. 右下：告警与峰值动态卡 ==================== */
const DEVICE_TYPE_MAP: Record<string, string> = {
  METER: '水表告警',
  WATER_QUALITY: '水质传感器',
  '1': '水表',
  '2': '水质传感器',
}

export function BentoActivityFeedCard({
  warnings,
  highUsageTimes,
  onDismissWarning,
  onDismissAll,
  compact = false,
}: {
  warnings: CampusWarning[]
  highUsageTimes: string[]
  onDismissWarning: (id: string) => void
  onDismissAll: () => void
  compact?: boolean
}) {
  const totalItems = warnings.length + highUsageTimes.length

  if (compact) {
    const firstWarn = warnings[0]
    const firstPeak = highUsageTimes[0]
    return (
      <div className="bento-card h-full p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#111827] truncate">告警与峰值动态</div>
          <span className="font-num text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569] flex-shrink-0">
            {totalItems} 项
          </span>
        </div>

        {firstWarn ? (
          <div className="p-2.5 rounded-[12px] bg-[#F8FAFC] border border-[#E5E9F0] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#111827] truncate">
                {DEVICE_TYPE_MAP[firstWarn.deviceType] || firstWarn.deviceType}
              </div>
              <div className="text-[11px] text-[#64748B] truncate">{firstWarn.eventDesc}</div>
            </div>
            <button
              type="button"
              onClick={() => onDismissWarning(firstWarn.id)}
              className="text-[11px] text-[#64748B] hover:text-[#DC2626] flex-shrink-0"
            >
              忽略
            </button>
          </div>
        ) : firstPeak ? (
          <div className="p-2.5 rounded-[12px] bg-[#F8FAFC] border border-[#E5E9F0] flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#111827]">高峰流量窗口</span>
            <span className="font-num text-xs font-semibold text-[#2568D4]">
              {new Date(firstPeak).toLocaleTimeString('zh-CN', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
        ) : (
          <div className="p-2.5 rounded-[12px] bg-[#F8FAFC] border border-[#E5E9F0] flex items-center gap-2">
            <CheckCircleOutlined style={{ fontSize: 14, color: '#15803D' }} />
            <span className="text-xs font-medium text-[#111827]">管网运行平稳 · 无异常</span>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="bento-card h-full p-5 flex flex-col justify-between overflow-hidden">
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between gap-2 mb-4 flex-shrink-0">
          <div className="text-sm font-semibold text-[#111827]">告警与峰值动态</div>
          <div className="flex items-center gap-1.5">
            {warnings.length > 0 && (
              <button
                type="button"
                onClick={onDismissAll}
                className="text-[11px] text-[#64748B] hover:text-[#DC2626] px-2 py-0.5 rounded-full hover:bg-[#FEF2F2] transition-colors flex items-center gap-1"
              >
                <DeleteOutlined style={{ fontSize: 10 }} />
                清除
              </button>
            )}
            <span className="font-num text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569]">
              {totalItems} 项
            </span>
          </div>
        </div>

        <div className="space-y-2.5 flex-1 min-h-0 overflow-y-auto pr-0.5">
          {warnings.slice(0, 2).map((w) => {
            const isWarn = w.eventLevel === 'WARN' || w.eventLevel === '1'
            return (
              <div
                key={w.id}
                className="p-3 rounded-[14px] bg-[#F8FAFC] border border-[#E5E9F0] flex items-start gap-3"
              >
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{
                    backgroundColor: isWarn ? PALETTE.warningSoft : PALETTE.dangerSoft,
                    color: isWarn ? PALETTE.warning : PALETTE.danger,
                  }}
                >
                  <AlertOutlined style={{ fontSize: 14 }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-[#111827] truncate">
                      {DEVICE_TYPE_MAP[w.deviceType] || w.deviceType}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDismissWarning(w.id)}
                      className="text-[11px] text-[#64748B] hover:text-[#DC2626] flex-shrink-0"
                    >
                      忽略
                    </button>
                  </div>
                  <div className="text-[11px] text-[#64748B] line-clamp-1 mt-0.5">
                    {w.eventDesc}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#94A3B8] font-num">
                    <span>{w.deviceCode}</span>
                    <span>
                      {w.eventTime
                        ? new Date(w.eventTime).toLocaleTimeString('zh-CN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ''}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}

          {highUsageTimes.slice(0, 2).map((t, idx) => (
            <div
              key={idx}
              className="p-3 rounded-[14px] bg-[#F8FAFC] border border-[#E5E9F0] flex items-center gap-3"
            >
              <div className="w-8 h-8 rounded-full bg-[#EEF4FD] text-[#2568D4] flex items-center justify-center flex-shrink-0">
                <ClockCircleOutlined style={{ fontSize: 14 }} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111827]">高峰流量窗口</span>
                  <span className="font-num text-xs font-semibold text-[#2568D4]">
                    {new Date(t).toLocaleTimeString('zh-CN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div className="text-[11px] text-[#64748B] mt-0.5">建议错峰加压与蓄水调度</div>
              </div>
            </div>
          ))}

          {warnings.length === 0 && highUsageTimes.length === 0 && (
            <div className="p-4 rounded-[14px] bg-[#F8FAFC] border border-[#E5E9F0] flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#ECFDF5] text-[#15803D] flex items-center justify-center flex-shrink-0">
                <CheckCircleOutlined style={{ fontSize: 15 }} />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#111827]">管网运行平稳</div>
                <div className="text-[11px] text-[#64748B] mt-0.5">当前无未处理告警或峰值异常</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
