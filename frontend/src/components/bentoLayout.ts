export type CardId =
  | 'zones'
  | 'trend'
  | 'forecast'
  | 'breakdown'
  | 'quota'
  | 'swing'
  | 'activity'
  | 'darkCampus'
  | 'readiness'

export type SizePresetKey =
  | '1x1'
  | '2x1'
  | '4x1'
  | '1x2'
  | '2x2'
  | '4x2'
  | '1x3'
  | '2x3'
  | '4x3'

export interface DashboardCardLayout {
  id: CardId
  preset: SizePresetKey
}

export interface SizePresetMeta {
  key: SizePresetKey
  label: string
  short: string
  col: 3 | 6 | 12
  row: 1 | 2 | 3
  spanClass: string
}

export const SIZE_PRESETS: Record<SizePresetKey, SizePresetMeta> = {
  '1x1': {
    key: '1x1',
    label: '紧凑小卡',
    short: '1×1',
    col: 3,
    row: 1,
    spanClass: 'col-span-1 md:col-span-3 xl:col-span-3 md:row-span-1',
  },
  '2x1': {
    key: '2x1',
    label: '横条宽卡',
    short: '2×1',
    col: 6,
    row: 1,
    spanClass: 'col-span-1 md:col-span-6 xl:col-span-6 md:row-span-1',
  },
  '4x1': {
    key: '4x1',
    label: '通栏横条',
    short: '4×1',
    col: 12,
    row: 1,
    spanClass: 'col-span-1 md:col-span-6 xl:col-span-12 md:row-span-1',
  },
  '1x2': {
    key: '1x2',
    label: '标准竖卡',
    short: '1×2',
    col: 3,
    row: 2,
    spanClass: 'col-span-1 md:col-span-3 xl:col-span-3 md:row-span-2',
  },
  '2x2': {
    key: '2x2',
    label: '宽幅主卡',
    short: '2×2',
    col: 6,
    row: 2,
    spanClass: 'col-span-1 md:col-span-6 xl:col-span-6 md:row-span-2',
  },
  '4x2': {
    key: '4x2',
    label: '通栏大卡',
    short: '4×2',
    col: 12,
    row: 2,
    spanClass: 'col-span-1 md:col-span-6 xl:col-span-12 md:row-span-2',
  },
  '1x3': {
    key: '1x3',
    label: '加高竖卡',
    short: '1×3',
    col: 3,
    row: 3,
    spanClass: 'col-span-1 md:col-span-3 xl:col-span-3 md:row-span-3',
  },
  '2x3': {
    key: '2x3',
    label: '宽幅加高',
    short: '2×3',
    col: 6,
    row: 3,
    spanClass: 'col-span-1 md:col-span-6 xl:col-span-6 md:row-span-3',
  },
  '4x3': {
    key: '4x3',
    label: '全景主屏',
    short: '4×3',
    col: 12,
    row: 3,
    spanClass: 'col-span-1 md:col-span-6 xl:col-span-12 md:row-span-3',
  },
}

export function matchPresetBySpan(col: 3 | 6 | 12, row: 1 | 2 | 3): SizePresetKey {
  const prefix = col === 3 ? '1' : col === 6 ? '2' : '4'
  return `${prefix}x${row}` as SizePresetKey
}

export const CARD_TITLES: Record<CardId, string> = {
  zones: '校园分区监测',
  trend: '用水趋势与基荷对照',
  forecast: '明日 AI 预测',
  breakdown: '用水结构构成',
  quota: '本月用水限额进度',
  swing: '校区用水波动指数',
  activity: '告警与峰值动态',
  darkCampus: '三校区设备与占比',
  readiness: '设备健康就绪度',
}

/**
 * 默认 1:2:1 非对称 Bento 布局（12 列 × 5 行无缝密排）
 */
export const DEFAULT_DASHBOARD_LAYOUT: DashboardCardLayout[] = [
  { id: 'zones', preset: '1x2' },
  { id: 'trend', preset: '2x2' },
  { id: 'forecast', preset: '1x2' },
  { id: 'breakdown', preset: '1x3' },
  { id: 'quota', preset: '1x1' },
  { id: 'swing', preset: '1x1' },
  { id: 'activity', preset: '1x3' },
  { id: 'darkCampus', preset: '1x2' },
  { id: 'readiness', preset: '1x2' },
]

const STORAGE_KEY = 'campus-water-dashboard-layout-v1'

export function loadDashboardLayout(): DashboardCardLayout[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_DASHBOARD_LAYOUT
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return DEFAULT_DASHBOARD_LAYOUT

    const validIds = new Set<CardId>(DEFAULT_DASHBOARD_LAYOUT.map((c) => c.id))
    const seen = new Set<CardId>()
    const result: DashboardCardLayout[] = []

    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        validIds.has(item.id) &&
        !seen.has(item.id) &&
        item.preset in SIZE_PRESETS
      ) {
        seen.add(item.id)
        result.push({ id: item.id, preset: item.preset })
      }
    }

    for (const fallback of DEFAULT_DASHBOARD_LAYOUT) {
      if (!seen.has(fallback.id)) {
        result.push(fallback)
      }
    }
    return result
  } catch {
    return DEFAULT_DASHBOARD_LAYOUT
  }
}

export function saveDashboardLayout(layout: DashboardCardLayout[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout))
  } catch {
    // 忽略隐私模式或存储受限错误
  }
}

export function isDefaultLayout(layout: DashboardCardLayout[]): boolean {
  if (layout.length !== DEFAULT_DASHBOARD_LAYOUT.length) return false
  return layout.every(
    (item, idx) =>
      item.id === DEFAULT_DASHBOARD_LAYOUT[idx].id &&
      item.preset === DEFAULT_DASHBOARD_LAYOUT[idx].preset
  )
}
