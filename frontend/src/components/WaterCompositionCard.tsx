import { useState, useMemo } from 'react'
import { Segmented, Spin } from 'antd'
import { BulbOutlined } from '@ant-design/icons'
import { PALETTE } from '@/theme/themeConfig'

export interface CompositionItem {
  name: string
  value: number
}

interface WaterCompositionCardProps {
  regionData: CompositionItem[]
  campusData: CompositionItem[]
  totalReferenceUsage: number
  waterSuggestion?: string | null
  loading?: boolean
}

const SLICE_COLORS = [PALETTE.brand, PALETTE.gray700, PALETTE.gray400, PALETTE.gray300]

export default function WaterCompositionCard({
  regionData,
  campusData,
  totalReferenceUsage,
  waterSuggestion,
  loading = false,
}: WaterCompositionCardProps) {
  const [dimension, setDimension] = useState<'region' | 'campus'>('region')

  const activeItems = useMemo(() => {
    const raw = dimension === 'region' ? regionData : campusData
    return [...raw].sort((a, b) => b.value - a.value)
  }, [dimension, regionData, campusData])

  const totalPct = useMemo(
    () => activeItems.reduce((sum, item) => sum + (Number.isFinite(item.value) ? item.value : 0), 0),
    [activeItems]
  )

  const insightText = useMemo(() => {
    if (waterSuggestion && !waterSuggestion.includes('余额不足')) {
      return waterSuggestion.replace(/^节水建议[:：]\s*/, '')
    }
    const top = activeItems[0]
    if (top && top.value > 0) {
      return `${top.name}用水占比最高（${top.value.toFixed(1)}%），建议作为重点节水巡检对象。`
    }
    return '待实时计量累积后，系统将自动识别高占比用水单元。'
  }, [activeItems, waterSuggestion])

  return (
    <div className="tray-shell h-full flex flex-col justify-between">
      <div className="tray-inner-card p-6 flex-1 flex flex-col justify-between">
        <div>
          {/* 头部：标题 + 维度切换 */}
          <div className="flex items-center justify-between gap-2 mb-5">
            <div>
              <div className="text-sm font-medium text-[#6B7280]">用水结构构成</div>
              <div className="font-num text-2xl font-semibold text-[#111827] mt-1">
                {totalPct > 0 ? `${totalPct.toFixed(0)}%` : '--'}
                <span className="text-xs font-normal text-[#6B7280] ml-1.5 font-sans">
                  {dimension === 'region' ? '校内区域分布' : '三校区分布'}
                </span>
              </div>
            </div>

            <Segmented
              size="small"
              value={dimension}
              onChange={(v) => setDimension(v as 'region' | 'campus')}
              options={[
                { label: '区域', value: 'region' },
                { label: '校区', value: 'campus' },
              ]}
            />
          </div>

          {loading ? (
            <div className="h-[220px] flex items-center justify-center">
              <Spin />
            </div>
          ) : (
            <>
              {/* 堆叠条看占比：仅第一项使用主强调色，其余按灰阶递增区分 */}
              <div className="mb-5">
                <div
                  className="h-3.5 w-full rounded-full bg-[#F3F4F6] overflow-hidden flex gap-0.5 p-0.5"
                  role="img"
                  aria-label="用水占比堆叠条"
                >
                  {totalPct > 0 ? (
                    activeItems.map((item, idx) => {
                      const widthPct = Math.max(4, (item.value / totalPct) * 100)
                      return (
                        <div
                          key={item.name}
                          className="h-full first:rounded-l-full last:rounded-r-full transition-all"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length],
                          }}
                          title={`${item.name}: ${item.value.toFixed(1)}%`}
                        />
                      )
                    })
                  ) : (
                    <div className="h-full w-full rounded-full bg-[#E5E7EB]" />
                  )}
                </div>
              </div>

              {/* 明细列表：文字左对齐，等宽数字右对齐 */}
              <div className="divide-y divide-[#F3F4F6]">
                {activeItems.map((item, idx) => {
                  const estimatedVol =
                    totalReferenceUsage > 0 ? (totalReferenceUsage * item.value) / 100 : 0
                  return (
                    <div
                      key={item.name}
                      className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length] }}
                        />
                        <span className="text-sm font-medium text-[#374151] truncate">
                          {item.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 flex-shrink-0">
                        <span className="font-num w-20 text-right text-xs text-[#6B7280]">
                          {estimatedVol > 0 ? `${estimatedVol.toFixed(1)} m³` : '--'}
                        </span>
                        <span className="font-num w-14 text-right text-sm font-semibold text-[#111827]">
                          {item.value.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 底部只留一条洞察（单行保持与左侧趋势卡白卡底边齐平，悬停看完整文本） */}
      <div
        className="px-3 pt-2.5 pb-1 min-h-[32px] flex items-center gap-2 text-xs text-[#4B5563]"
        title={insightText}
      >
        <BulbOutlined
          className="flex-shrink-0"
          style={{ color: PALETTE.brand, fontSize: 13 }}
        />
        <span className="truncate">{insightText}</span>
      </div>
    </div>
  )
}
