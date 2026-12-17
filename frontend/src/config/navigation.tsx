import type { ReactNode } from 'react'
import {
  DashboardOutlined,
  FundOutlined,
  DeploymentUnitOutlined,
  ToolOutlined,
  FileExcelOutlined,
  QuestionCircleOutlined,
} from '@ant-design/icons'

export interface NavigationItem {
  id: string
  label: string
  subtitle: string
  path: string
  icon: ReactNode
}

export const NAV_ITEMS: NavigationItem[] = [
  {
    id: 'dashboard',
    label: '仪表盘',
    subtitle: 'CAMPUS OVERVIEW',
    path: '/dashboard',
    icon: <DashboardOutlined style={{ fontSize: 20 }} />,
  },
  {
    id: 'monitoring',
    label: '实时监测',
    subtitle: 'LIVE TELEMETRY',
    path: '/monitoring',
    icon: <FundOutlined style={{ fontSize: 20 }} />,
  },
  {
    id: 'digital-twin',
    label: '数字孪生',
    subtitle: 'DIGITAL TWIN',
    path: '/digital-twin',
    icon: <DeploymentUnitOutlined style={{ fontSize: 20 }} />,
  },
  {
    id: 'repair',
    label: '报修管理',
    subtitle: 'MAINTENANCE',
    path: '/repair',
    icon: <ToolOutlined style={{ fontSize: 20 }} />,
  },
  {
    id: 'reports',
    label: '数据报表',
    subtitle: 'DATA EXPORT',
    path: '/reports',
    icon: <FileExcelOutlined style={{ fontSize: 20 }} />,
  },
  {
    id: 'help',
    label: '帮助中心',
    subtitle: 'HELP CENTER',
    path: '/help',
    icon: <QuestionCircleOutlined style={{ fontSize: 20 }} />,
  },
]

export function getActiveNavigation(pathname: string): NavigationItem {
  return (
    NAV_ITEMS.find((item) => pathname === item.path || pathname.startsWith(`${item.path}/`)) ??
    NAV_ITEMS[0]
  )
}
