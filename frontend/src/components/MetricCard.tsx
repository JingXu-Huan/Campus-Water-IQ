import type { ReactNode } from 'react'
import { Tooltip, Skeleton } from 'antd'
import { QuestionCircleOutlined, ArrowUpOutlined, ArrowDownOutlined } from '@ant-design/icons'
import { PALETTE } from '@/theme/themeConfig'

export type MetricTone = 'brand' | 'teal' | 'indigo' | 'success' | 'warning' | 'danger'
export type MetricSlotVariant = 'sparkline' | 'bars' | 'avatars' | 'ring'

export interface MetricAvatarItem {
  label: string
  hint?: string
  accent?: boolean
}

export interface MetricSlotConfig {
  variant: MetricSlotVariant
  points?: number[]
  avatars?: MetricAvatarItem[]
  extraCount?: number
  percent?: number
}

interface MetricCardProps {
  title: string
  tooltip?: string
  value: ReactNode
  unit?: string
  subtitle?: ReactNode
  /** 底部左侧的涨幅/状态角标文本，例如 "+12.4%" 或 "在线正常" */
  delta?: string
  /** 涨幅或正向状态使用语义绿 */
  deltaPositive?: boolean
  icon: ReactNode
  /** 保留兼容旧页面的 tone 属性，内部统一收敛到灰阶 + 单强调色 */
  tone?: MetricTone
  badge?: ReactNode
  slotConfig?: MetricSlotConfig
  slot?: ReactNode
  loading?: boolean
}

function renderSlot(slotConfig?: MetricSlotConfig, customSlot?: ReactNode): ReactNode {
  if (customSlot) return customSlot
  if (!slotConfig) return null

  const { variant, points = [], avatars = [], extraCount = 0, percent = 0 } = slotConfig

  if (variant === 'sparkline') {
    const safePoints = points.length >= 2 ? points : [0, 0, 0, 0, 0, 0, 0]
    const width = 160
    const height = 44
    const padX = 4
    const padY = 6
    const min = Math.min(...safePoints)
    const max = Math.max(...safePoints)
    const span = max - min || 1
    const hasData = max > 0

    const coords = safePoints.map((val, idx) => {
      const x = padX + (idx / (safePoints.length - 1)) * (width - padX * 2)
      const y = hasData
        ? height - padY - ((val - min) / span) * (height - padY * 2)
        : height - padY - 6
      return { x, y }
    })

    const polylinePoints = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
    const areaPath = `M ${coords[0].x.toFixed(1)},${height} L ${coords
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' L ')} L ${coords[coords.length - 1].x.toFixed(1)},${height} Z`
    const lastPoint = coords[coords.length - 1]

    return (
      <div className="h-11 w-full flex items-center" aria-label="趋势折线插槽">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-11 overflow-visible">
          <defs>
            <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={PALETTE.brand} stopOpacity="0.16" />
              <stop offset="100%" stopColor={PALETTE.brand} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill="url(#sparkFill)" />
          <polyline
            fill="none"
            stroke={PALETTE.brand}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />
          <circle
            cx={lastPoint.x}
            cy={lastPoint.y}
            r="3.5"
            fill="#FFFFFF"
            stroke={PALETTE.brand}
            strokeWidth="2"
          />
        </svg>
      </div>
    )
  }

  if (variant === 'bars') {
    const safeBars = points.length > 0 ? points : [0, 0, 0, 0, 0, 0, 0]
    const max = Math.max(...safeBars, 1)
    const lastIndex = safeBars.length - 1

    return (
      <div className="h-11 w-full flex items-end gap-1.5 pt-1" aria-label="柱形对比插槽">
        {safeBars.map((val, idx) => {
          const heightPct = val > 0 ? Math.max(18, Math.round((val / max) * 100)) : 14
          const isFocus = idx === lastIndex
          return (
            <div key={idx} className="flex-1 h-full flex items-end">
              <div
                className="w-full rounded-t-[4px] transition-all"
                style={{
                  height: `${heightPct}%`,
                  backgroundColor: isFocus ? PALETTE.brand : PALETTE.gray300,
                }}
              />
            </div>
          )
        })}
      </div>
    )
  }

  if (variant === 'avatars') {
    const visible = avatars.slice(0, 4)
    const tones = ['#111827', '#4B5563', '#6B7280', '#9CA3AF']

    return (
      <div className="h-11 flex items-center justify-between" aria-label="节点头像组插槽">
        <div className="flex items-center -space-x-2">
          {visible.map((item, idx) => (
            <Tooltip key={item.label} title={item.hint || item.label}>
              <div
                className="w-8 h-8 rounded-full border-2 border-white flex items-center justify-center text-[11px] font-semibold text-white select-none shadow-xs"
                style={{
                  backgroundColor: item.accent ? PALETTE.brand : tones[idx % tones.length],
                }}
              >
                {item.label}
              </div>
            </Tooltip>
          ))}
          {extraCount > 0 && (
            <div className="font-num h-8 px-2.5 rounded-full border-2 border-white bg-[#F3F4F6] text-[#374151] text-[11px] font-semibold flex items-center justify-center">
              +{extraCount}
            </div>
          )}
        </div>
        <span className="font-num text-[11px] text-[#6B7280]">在线簇群</span>
      </div>
    )
  }

  // variant === 'ring'
  const clamped = Math.max(0, Math.min(100, percent))
  const size = 44
  const strokeWidth = 4.5
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - clamped / 100)

  return (
    <div className="h-11 flex items-center justify-between gap-3" aria-label="进度环插槽">
      <div className="flex-1">
        <div className="h-1.5 w-full rounded-full bg-[#F3F4F6] overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${clamped}%`, backgroundColor: PALETTE.brand }}
          />
        </div>
        <div className="font-num text-[11px] text-[#6B7280] mt-1.5">
          健康度 {clamped.toFixed(0)}%
        </div>
      </div>
      <div className="relative w-11 h-11 flex items-center justify-center flex-shrink-0">
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#E5E7EB"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={PALETTE.brand}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <span className="font-num absolute text-[10px] font-semibold text-[#111827]">
          {Math.round(clamped)}%
        </span>
      </div>
    </div>
  )
}

export default function MetricCard({
  title,
  tooltip,
  value,
  unit,
  subtitle,
  delta,
  deltaPositive = true,
  icon,
  tone = 'brand',
  badge,
  slotConfig,
  slot,
  loading = false,
}: MetricCardProps) {
  const iconColor =
    tone === 'danger'
      ? PALETTE.danger
      : tone === 'warning'
      ? PALETTE.warning
      : PALETTE.brand

  return (
    <div className="tray-shell h-full flex flex-col justify-between">
      {/* 内层白卡：圆角 12px + 底托内边距 8px = 外层 20px 同心圆角；所有元素共用左边线 */}
      <div className="tray-inner-card p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* 标题行：左侧 20px 图标与卡片标题/数值共用左边线 */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-5 h-5 flex items-center justify-center flex-shrink-0 text-base"
                style={{ color: iconColor }}
              >
                {icon}
              </span>
              <span className="text-sm font-medium text-[#6B7280] truncate">{title}</span>
              {tooltip && (
                <Tooltip title={tooltip} placement="top">
                  <QuestionCircleOutlined className="text-[#9CA3AF] hover:text-[#2A6F8E] cursor-help flex-shrink-0" />
                </Tooltip>
              )}
            </div>
            {badge && <div className="flex-shrink-0">{badge}</div>}
          </div>

          {loading ? (
            <Skeleton active title={{ width: '60%' }} paragraph={{ rows: 1, width: '80%' }} />
          ) : (
            <div className="font-num text-[28px] font-semibold text-[#111827] tracking-tight leading-tight flex items-baseline gap-1.5">
              <span>{value}</span>
              {unit && <span className="text-xs font-medium text-[#6B7280]">{unit}</span>}
            </div>
          )}
        </div>

        {/* 可切换插槽：折线 / 柱形 / 头像组 / 进度环 */}
        {!loading && (slotConfig || slot) && (
          <div className="mt-4 pt-3 border-t border-[#F3F4F6]">
            {renderSlot(slotConfig, slot)}
          </div>
        )}
      </div>

      {/* 底托辅助信息区：左侧绿色指标涨幅，右侧辅助对比文案 */}
      {(delta || subtitle) && (
        <div className="px-3 pt-2.5 pb-1 flex items-center justify-between gap-2 text-xs">
          {delta ? (
            <span
              className="font-num inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full"
              style={
                deltaPositive
                  ? {
                      color: PALETTE.successText,
                      backgroundColor: PALETTE.successSoft,
                    }
                  : {
                      color: PALETTE.textSecondary,
                      backgroundColor: '#E5E7EB',
                    }
              }
            >
              {deltaPositive ? (
                <ArrowUpOutlined style={{ fontSize: 10 }} />
              ) : (
                <ArrowDownOutlined style={{ fontSize: 10 }} />
              )}
              <span>{delta}</span>
            </span>
          ) : (
            <span />
          )}

          {subtitle && (
            <span className="text-[#6B7280] truncate text-right">{subtitle}</span>
          )}
        </div>
      )}
    </div>
  )
}
