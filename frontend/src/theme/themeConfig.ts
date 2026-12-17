import type { ThemeConfig } from 'antd'

/**
 * 灰阶层次 + 单一强调色（Hydro-Slate）设计令牌
 * 规则一：4px 倍数统一间距刻度（4, 8, 12, 16, 20, 24）
 * 规则二：正文无衬线，数字等宽 + tabular-nums
 * 规则三：灰阶区分层级，仅用一个主强调色突出重点，绿色仅用于正增长指标
 * 规则四：共用对齐边 & 同心圆角（外圆角 20px = 内圆角 12px + 底托内边距 8px）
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
  inner: 12,
  trayPadding: 8,
  outer: 20, // 12 + 8 = 20px 同心圆角
  control: 10,
  pill: 999,
} as const

export const PALETTE = {
  // 单一主强调色
  brand: '#2A6F8E',
  brandHover: '#235E79',
  brandActive: '#1B4A60',
  brandSoft: '#EEF5F9',
  brandBorder: '#C9DFEC',

  // 图表黑线（基准/对照）与灰度阶梯
  inkLine: '#111827',
  gray700: '#374151',
  gray500: '#6B7280',
  gray400: '#9CA3AF',
  gray300: '#D1D5DB',
  gray200: '#E5E7EB',
  gray100: '#F3F4F6',

  // 语义绿色（用于正涨幅与健康在线状态）
  success: '#16A34A',
  successText: '#15803D',
  successSoft: '#ECFDF5',
  successBorder: '#BBF7D0',

  // 语义告警色（仅异常状态使用，保持低饱和度）
  warning: '#B45309',
  warningSoft: '#FFFBEB',
  warningBorder: '#FDE68A',

  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',

  // 灰阶表面层次：画布 -> 底托 -> 白卡
  canvas: '#F5F6F8',
  tray: '#ECEEF2',
  trayBorder: '#E2E5EC',
  surface: '#FFFFFF',
  surfaceSubtle: '#F9FAFB',
  border: '#E5E7EB',
  borderSoft: '#F1F3F5',

  // 文本灰阶
  textPrimary: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  textLight: '#9CA3AF',

  // 侧边栏灰阶表面
  sidebarBg: '#F8F9FB',
  sidebarActiveBg: '#FFFFFF',
  sidebarBorder: '#E5E7EB',

  // 兼容旧页面引用的中性映射
  teal: '#2A6F8E',
  tealSoft: '#EEF5F9',
  indigo: '#374151',
  indigoSoft: '#F3F4F6',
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
    borderRadius: RADIUS.control,
    borderRadiusLG: RADIUS.inner,
    borderRadiusSM: 8,
    fontFamily:
      "'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Segoe UI', sans-serif",
    fontFamilyCode:
      "'JetBrains Mono', 'SFMono-Regular', 'Cascadia Mono', ui-monospace, Menlo, Monaco, Consolas, monospace",
    boxShadowSecondary: '0 4px 16px rgba(17, 24, 39, 0.06)',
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
      borderRadiusLG: RADIUS.inner,
      paddingLG: SPACING.xl,
    },
    Button: {
      controlHeight: 40,
      controlHeightLG: 44,
      controlHeightSM: 32,
      borderRadius: RADIUS.control,
      primaryShadow: '0 1px 2px rgba(42, 111, 142, 0.2)',
    },
    Input: {
      controlHeight: 40,
      controlHeightLG: 44,
      borderRadius: RADIUS.control,
      activeShadow: '0 0 0 3px rgba(42, 111, 142, 0.12)',
    },
    Select: {
      controlHeight: 40,
      borderRadius: RADIUS.control,
    },
    Table: {
      headerBg: PALETTE.surfaceSubtle,
      headerColor: PALETTE.textSecondary,
      rowHoverBg: PALETTE.canvas,
      borderColor: PALETTE.borderSoft,
    },
    Segmented: {
      trackBg: PALETTE.tray,
      itemSelectedBg: PALETTE.surface,
      itemSelectedColor: PALETTE.textPrimary,
      borderRadius: RADIUS.control,
      controlHeight: 40,
    },
    Tag: {
      borderRadiusSM: 999,
    },
  },
}

export const chartTooltipStyle: React.CSSProperties = {
  borderRadius: '12px',
  border: '1px solid #E5E7EB',
  backgroundColor: 'rgba(255, 255, 255, 0.98)',
  boxShadow: '0 8px 24px rgba(17, 24, 39, 0.08)',
  color: '#111827',
  fontSize: '12px',
}
