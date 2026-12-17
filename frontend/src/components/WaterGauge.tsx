import { Progress } from 'antd'
import { PALETTE } from '@/theme/themeConfig'

interface WaterGaugeProps {
  value: number
  max?: number
  size?: number
  color?: string
  dynamicThreshold?: boolean
  showLabel?: boolean
}

/**
 * 基于 Ant Design Progress 的低饱和仪表盘指示器
 */
export default function WaterGauge({
  value,
  max = 0.6,
  size = 64,
  color = PALETTE.brand,
  dynamicThreshold = false,
  showLabel = false,
}: WaterGaugeProps) {
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0
  const percent = Math.round(ratio * 100)

  let strokeColor = color
  if (dynamicThreshold) {
    if (ratio > 0.8) strokeColor = PALETTE.danger
    else if (ratio > 0.5) strokeColor = PALETTE.warning
    else strokeColor = PALETTE.success
  }

  return (
    <Progress
      type="dashboard"
      percent={percent}
      size={size}
      strokeWidth={9}
      strokeColor={strokeColor}
      railColor="#E8EEF3"
      format={showLabel ? () => `${percent}%` : () => ''}
    />
  )
}
