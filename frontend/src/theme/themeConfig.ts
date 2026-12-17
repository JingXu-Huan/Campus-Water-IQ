import type { ThemeConfig } from 'antd'

/**
 * 冷静水务蓝 + 灰阶（Pure Blue + Slate Bento）设计令牌
 * 仅保留单一主题蓝色（#2568D4）突出关键指标与焦点，其余界面收敛为清晰灰阶，
 * 语义色仅用于真实在线/离线/告警状态，避免装饰色干扰可视化读数。
 */
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const

export const RADIUS = {
  inner: 14,
  trayPadding: 8,
  outer: 22,
  control: 12,
  pill: 999,
} as const

export const PALETTE = {
  // 单一主题蓝（Water Blue）
  brand: '#2568D4',
  brandHover: '#1D56B8',
  brandActive: '#174699',
  brandSoft: '#EEF4FD',
  brandBorder: '#D4E4FA',
  brandLight: '#6096E6',
  brandPale: '#93B8F2',

  // 深蓝对比主卡（保留 Bento 视觉锚点，同属蓝色系）
  navySurface: '#0F1E33',
  navyBorder: '#1E3250',

  // 灰度阶梯
  inkLine: '#111827',
  gray700: '#334155',
  gray500: '#64748B',
  gray400: '#94A3B8',
  gray300: '#CBD5E1',
  gray200: '#E2E8F0',
  gray100: '#F1F5F9',

  // 语义状态色（严格克制，仅用于真实状态）
  success: '#16A34A',
  successText: '#15803D',
  successSoft: '#ECFDF5',
  successBorder: '#BBF7D0',

  warning: '#D97706',
  warningSoft: '#FFFBEB',
  warningBorder: '#FDE68A',

  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',

  // 表面层次
  canvas: '#F5F7FA',
  tray: '#ECEFF4',
  trayBorder: '#E2E8F0',
  surface: '#FFFFFF',
  surfaceSubtle: '#F8FAFC',
  border: '#E5E9F0',
  borderSoft: '#F1F5F9',

  // 文本灰阶
  textPrimary: '#111827',
  textSecondary: '#475569',
  textMuted: '#64748B',
  textLight: '#94A3B8',

  // 侧边栏
  sidebarBg: '#F8FAFC',
  sidebarActiveBg: '#EEF4FD',
  sidebarBorder: '#E5E9F0',

  // 兼容旧页面引用的中性/蓝色映射
  teal: '#3B7DDD',
  tealSoft: '#EEF4FD',
  indigo: '#475569',
  indigoSoft: '#F1F5F9',
} as const

export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: PALETTE.brand,
    colorInfo: PALETTE.brand,
    colorSuccess: PALETTE.success,
    colorWarning: PALETTE.warning,
    colorError: PALETTE.danger,
    colorBgLayout: PALETTE.canvas,
    colorBgContainer: PALETTE.surface,
    colorBorder: PALETTE.border,
    colorBorderSecondary: PALETTE.borderSoft,
    colorText: PALETTE.textPrimary,
    colorTextSecondary: PALETTE.textSecondary,
    colorTextTertiary: PALETTE.textMuted,
    borderRadius: 12,
    borderRadiusLG: 20,
    borderRadiusSM: 8,
    fontFamily:
      "'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Segoe UI', sans-serif",
    fontFamilyCode:
      "'JetBrains Mono', 'SFMono-Regular', 'Cascadia Mono', ui-monospace, Menlo, Monaco, Consolas, monospace",
    boxShadowSecondary: '0 6px 24px rgba(15, 23, 42, 0.06)',
  },
  components: {
    Layout: {
      bodyBg: PALETTE.canvas,
      headerBg: 'rgba(255, 255, 255, 0.92)',
      siderBg: PALETTE.sidebarBg,
      headerPadding: '0 24px',
      headerHeight: 72,
    },
    Card: {
      borderRadiusLG: 20,
      paddingLG: 20,
    },
    Button: {
      controlHeight: 40,
      controlHeightLG: 44,
      controlHeightSM: 32,
      borderRadius: 999,
      primaryShadow: '0 2px 6px rgba(37, 104, 212, 0.18)',
    },
    Input: {
      controlHeight: 40,
      controlHeightLG: 44,
      borderRadius: 12,
      activeShadow: '0 0 0 3px rgba(37, 104, 212, 0.12)',
    },
    Select: {
      controlHeight: 40,
      borderRadius: 999,
    },
    Table: {
      headerBg: PALETTE.surfaceSubtle,
      headerColor: PALETTE.textSecondary,
      rowHoverBg: PALETTE.canvas,
      borderColor: PALETTE.borderSoft,
    },
    Segmented: {
      trackBg: '#EDF1F7',
      itemSelectedBg: PALETTE.brand,
      itemSelectedColor: '#FFFFFF',
      borderRadius: 999,
      controlHeight: 36,
    },
    Tag: {
      borderRadiusSM: 999,
    },
  },
}

export const chartTooltipStyle: React.CSSProperties = {
  borderRadius: '14px',
  border: '1px solid #E5E9F0',
  backgroundColor: 'rgba(255, 255, 255, 0.98)',
  boxShadow: '0 10px 28px rgba(15, 23, 42, 0.08)',
  color: '#111827',
  fontSize: '12px',
}
