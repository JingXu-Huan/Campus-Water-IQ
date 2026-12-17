import { useState, useEffect, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Layout, Avatar, Button, Tooltip, Dropdown } from 'antd'
import type { MenuProps } from 'antd'
import {
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  UserOutlined,
  LogoutOutlined,
  SettingOutlined,
  CompassOutlined,
} from '@ant-design/icons'
import { Droplets } from 'lucide-react'
import { NAV_ITEMS, getActiveNavigation } from '@/config/navigation'
import { useAuthStore } from '@/store/authStore'
import { PALETTE } from '@/theme/themeConfig'
import ProfileModal from './ProfileModal'

const { Sider, Header, Content } = Layout

interface AppLayoutProps {
  title?: string
  subtitle?: string
  greeting?: ReactNode
  headerExtra?: ReactNode
  siderExtra?: (collapsed: boolean) => ReactNode
  children: ReactNode
}

export default function AppLayout({
  title,
  subtitle,
  greeting,
  headerExtra,
  siderExtra,
  children,
}: AppLayoutProps) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { uid, nickname, avatar, clearAuth } = useAuthStore()
  const [collapsed, setCollapsed] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  const activeNav = getActiveNavigation(pathname)
  const pageTitle = title || activeNav.label
  const pageSubtitle = subtitle || activeNav.subtitle

  useEffect(() => {
    document.title = `校园水务数字孪生平台 - ${pageTitle}`
  }, [pageTitle])

  const handleLogout = () => {
    clearAuth()
    navigate('/login')
  }

  const userMenuItems: MenuProps['items'] = [
    {
      key: 'profile',
      icon: <SettingOutlined />,
      label: '个人中心',
      onClick: () => setProfileOpen(true),
    },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      danger: true,
      onClick: handleLogout,
    },
  ]

  return (
    <Layout className="h-screen overflow-hidden bg-[#F5F6F8]">
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        width={240}
        collapsedWidth={72}
        className="water-sider flex flex-col h-screen"
      >
        <div className="flex flex-col h-full">
          {/* 品牌标志区：20px 图标 + 12px 间隔 + 文字，与导航共用左对齐边 */}
          <div className="h-[72px] px-3 flex items-center justify-between border-b border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className={`flex items-center gap-3 px-3 py-2 rounded-[10px] text-left transition-colors hover:bg-[#ECEEF2]/60 ${
                collapsed ? 'w-full justify-center px-0' : 'flex-1 min-w-0'
              }`}
            >
              <span
                className="w-5 h-5 flex items-center justify-center flex-shrink-0"
                style={{ color: PALETTE.brand }}
              >
                <Droplets size={20} strokeWidth={2} />
              </span>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#111827] tracking-tight truncate leading-tight">
                    校园水务平台
                  </div>
                  <div className="text-[11px] font-medium text-[#6B7280] tracking-wider uppercase truncate mt-0.5">
                    Water Twin
                  </div>
                </div>
              )}
            </button>

            {!collapsed && (
              <Tooltip title="收起侧边栏" placement="right">
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#6B7280] hover:text-[#111827] hover:bg-[#ECEEF2] transition-colors flex-shrink-0"
                  aria-label="收起侧边栏"
                >
                  <MenuFoldOutlined style={{ fontSize: 16 }} />
                </button>
              </Tooltip>
            )}
          </div>

          {/* 收起态展开按钮：保持 20px 图标居中对齐 */}
          {collapsed && (
            <div className="px-3 pt-3">
              <Tooltip title="展开侧边栏" placement="right">
                <button
                  type="button"
                  onClick={() => setCollapsed(false)}
                  className="w-full h-10 flex items-center justify-center rounded-[10px] text-[#6B7280] hover:text-[#111827] hover:bg-[#ECEEF2] transition-colors"
                  aria-label="展开侧边栏"
                >
                  <MenuUnfoldOutlined style={{ fontSize: 20 }} />
                </button>
              </Tooltip>
            </div>
          )}

          {/* 主导航区：严格 20px 图标 + 12px 间隔 + 文字，图标与文字各自左对齐 */}
          <div className="flex-1 overflow-y-auto px-3 py-4">
            {!collapsed && (
              <div className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#9CA3AF]">
                系统导航
              </div>
            )}
            <nav className="space-y-1" aria-label="主导航">
              {NAV_ITEMS.map((item) => {
                const isActive = activeNav.path === item.path
                return (
                  <Tooltip
                    key={item.path}
                    title={collapsed ? item.label : undefined}
                    placement="right"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(item.path)}
                      className={`w-full h-10 px-3 rounded-[10px] flex items-center gap-3 text-left transition-colors ${
                        collapsed ? 'justify-center px-0' : ''
                      } ${
                        isActive
                          ? 'bg-white text-[#111827] border border-[#E5E7EB] shadow-card font-semibold'
                          : 'text-[#6B7280] hover:text-[#111827] hover:bg-[#ECEEF2]/70 border border-transparent font-medium'
                      }`}
                    >
                      <span
                        className="w-5 h-5 flex items-center justify-center flex-shrink-0"
                        style={{ color: isActive ? PALETTE.brand : '#6B7280' }}
                      >
                        {item.icon}
                      </span>
                      {!collapsed && (
                        <span className="text-sm truncate leading-none">{item.label}</span>
                      )}
                    </button>
                  </Tooltip>
                )
              })}
            </nav>

            {siderExtra && (
              <div className="mt-4 pt-4 border-t border-[#E5E7EB]">
                {siderExtra(collapsed)}
              </div>
            )}
          </div>

          {/* 底部用户信息：20px 对齐基线 + 12px 间隔 */}
          <div className="p-3 border-t border-[#E5E7EB]">
            <Dropdown menu={{ items: userMenuItems }} placement="topRight" trigger={['click']}>
              <button
                type="button"
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-[10px] text-left hover:bg-[#ECEEF2]/80 transition-colors ${
                  collapsed ? 'justify-center px-0' : ''
                }`}
              >
                <Avatar
                  size={20}
                  src={avatar || undefined}
                  icon={<UserOutlined style={{ fontSize: 12 }} />}
                  className="flex-shrink-0"
                  style={{ backgroundColor: PALETTE.brand }}
                />
                {!collapsed && (
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-[#111827] truncate leading-tight">
                      {nickname || '校园用户'}
                    </div>
                    <div className="font-num text-[11px] text-[#6B7280] truncate mt-0.5">
                      {uid || '未知账号'}
                    </div>
                  </div>
                )}
              </button>
            </Dropdown>
          </div>
        </div>
      </Sider>

      <Layout className="flex-1 flex flex-col overflow-hidden bg-[#F5F6F8]">
        {/* 顶栏：问候语与右侧 40px 控件共用水平中心线，左侧 24px 与主内容卡片共用左边线 */}
        <Header
          className="flex items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-sm z-10 flex-shrink-0 flex-wrap"
          style={{ height: 'auto', minHeight: 72, lineHeight: 'normal', padding: '16px 24px' }}
        >
          <div className="min-w-0 flex items-center">
            {greeting ? (
              greeting
            ) : (
              <div>
                <div className="text-[11px] font-medium tracking-[0.12em] text-[#9CA3AF] uppercase leading-none mb-1">
                  {pageSubtitle}
                </div>
                <h1 className="text-lg font-semibold text-[#111827] leading-tight truncate m-0">
                  {pageTitle}
                </h1>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 flex-wrap justify-end">
            {headerExtra}
            {activeNav.path !== '/dashboard' && (
              <Button
                type="default"
                icon={<CompassOutlined />}
                onClick={() => navigate('/dashboard')}
                className="h-10 px-4 rounded-[10px] border-[#E5E7EB] text-[#374151] hover:text-[#111827] hidden sm:inline-flex items-center"
              >
                返回概览
              </Button>
            )}
          </div>
        </Header>

        <Content className="water-canvas flex-1 overflow-y-auto p-6">
          {children}
        </Content>
      </Layout>

      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </Layout>
  )
}
