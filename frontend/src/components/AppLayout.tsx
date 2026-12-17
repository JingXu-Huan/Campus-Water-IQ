import {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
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
import { LayoutGroup, motion } from 'framer-motion'
import { BrandLogo } from './BrandLogo'
import { NAV_ITEMS, getActiveNavigation } from '@/config/navigation'
import { useAuthStore } from '@/store/authStore'
import { PALETTE } from '@/theme/themeConfig'
import ProfileModal from './ProfileModal'

const { Sider, Header, Content } = Layout

const CAPSULE_SPRING = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 30,
  mass: 0.85,
}

interface AppShellContextValue {
  collapsed: boolean
  greetingEl: HTMLDivElement | null
  headerExtraEl: HTMLDivElement | null
  siderExtraEl: HTMLDivElement | null
}

const AppShellContext = createContext<AppShellContextValue | null>(null)

export function AppShell({ children }: { children?: ReactNode }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { uid, nickname, avatar, clearAuth } = useAuthStore()
  const [collapsed, setCollapsed] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  const [greetingEl, setGreetingEl] = useState<HTMLDivElement | null>(null)
  const [headerExtraEl, setHeaderExtraEl] = useState<HTMLDivElement | null>(null)
  const [siderExtraEl, setSiderExtraEl] = useState<HTMLDivElement | null>(null)

  const activeNav = getActiveNavigation(pathname)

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

  const ctxValue = useMemo(
    () => ({
      collapsed,
      greetingEl,
      headerExtraEl,
      siderExtraEl,
    }),
    [collapsed, greetingEl, headerExtraEl, siderExtraEl]
  )

  return (
    <AppShellContext.Provider value={ctxValue}>
      <Layout className="h-screen overflow-hidden bg-[#F5F7FA]">
        <Sider
          collapsible
          collapsed={collapsed}
          onCollapse={setCollapsed}
          trigger={null}
          width={236}
          collapsedWidth={72}
          className="water-sider flex flex-col h-screen"
        >
          <div className="flex flex-col h-full">
            {/* 品牌标志区 */}
            <div className="h-[72px] px-3 flex items-center justify-between border-b border-[#E5E9F0]">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className={`flex items-center gap-3 px-3 py-2 rounded-[12px] text-left transition-colors hover:bg-[#F1F5F9] ${
                  collapsed ? 'w-full justify-center px-0' : 'flex-1 min-w-0'
                }`}
              >
                <span className="w-7 h-7 flex items-center justify-center flex-shrink-0">
                  <BrandLogo size={26} />
                </span>
                {!collapsed && (
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#111827] tracking-tight truncate leading-tight">
                      校园水务平台
                    </div>
                  </div>
                )}
              </button>

              {!collapsed && (
                <Tooltip title="收起侧边栏" placement="right">
                  <button
                    type="button"
                    onClick={() => setCollapsed(true)}
                    className="w-8 h-8 rounded-[10px] flex items-center justify-center text-[#64748B] hover:text-[#111827] hover:bg-[#F1F5F9] transition-colors flex-shrink-0"
                    aria-label="收起侧边栏"
                  >
                    <MenuFoldOutlined style={{ fontSize: 16 }} />
                  </button>
                </Tooltip>
              )}
            </div>

            {/* 收起态展开按钮 */}
            {collapsed && (
              <div className="px-3 pt-3">
                <Tooltip title="展开侧边栏" placement="right">
                  <button
                    type="button"
                    onClick={() => setCollapsed(false)}
                    className="w-full h-10 flex items-center justify-center rounded-[12px] text-[#64748B] hover:text-[#111827] hover:bg-[#F1F5F9] transition-colors"
                    aria-label="展开侧边栏"
                  >
                    <MenuUnfoldOutlined style={{ fontSize: 20 }} />
                  </button>
                </Tooltip>
              </div>
            )}

            {/* 主导航区：20px 图标 + 12px 间隔 + 弹性蓝胶囊滑动指示 */}
            <div className="flex-1 overflow-y-auto px-3 py-4">
              {!collapsed && (
                <div className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
                  系统导航
                </div>
              )}
              <LayoutGroup id="sidebar-nav">
                <nav className="space-y-1 relative" aria-label="主导航">
                  {NAV_ITEMS.map((item) => {
                    const isActive = activeNav.path === item.path
                    return (
                      <Tooltip
                        key={item.path}
                        title={collapsed ? item.label : undefined}
                        placement="right"
                      >
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => navigate(item.path)}
                          className={`relative w-full h-10 px-3 rounded-full flex items-center gap-3 text-left transition-colors select-none ${
                            collapsed ? 'justify-center px-0' : ''
                          } ${
                            isActive
                              ? 'text-[#2568D4] font-semibold'
                              : 'text-[#475569] hover:text-[#111827] hover:bg-[#F1F5F9]/80 font-medium'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="sidebar-nav-pill"
                              transition={CAPSULE_SPRING}
                              className="absolute inset-0 rounded-full bg-[#EEF4FD] border border-[#D4E4FA]"
                              aria-hidden="true"
                            />
                          )}
                          <span
                            className="relative z-10 w-5 h-5 flex items-center justify-center flex-shrink-0 transition-colors"
                            style={{ color: isActive ? PALETTE.brand : '#64748B' }}
                          >
                            {item.icon}
                          </span>
                          {!collapsed && (
                            <span className="relative z-10 text-sm truncate leading-none flex-1">
                              {item.label}
                            </span>
                          )}
                        </motion.button>
                      </Tooltip>
                    )
                  })}
                </nav>
              </LayoutGroup>

              {/* 页面侧栏扩展插槽容器 */}
              <div ref={setSiderExtraEl} />
            </div>

            {/* 底部用户信息 */}
            <div className="p-3 border-t border-[#E5E9F0]">
              <Dropdown menu={{ items: userMenuItems }} placement="topRight" trigger={['click']}>
                <button
                  type="button"
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-full text-left hover:bg-[#F1F5F9] transition-colors ${
                    collapsed ? 'justify-center px-0' : ''
                  }`}
                >
                  <Avatar
                    size={24}
                    src={avatar || undefined}
                    icon={<UserOutlined style={{ fontSize: 12 }} />}
                    className="flex-shrink-0"
                    style={{ backgroundColor: PALETTE.brand, color: '#FFFFFF' }}
                  />
                  {!collapsed && (
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-[#111827] truncate leading-tight">
                        {nickname || '校园用户'}
                      </div>
                      <div className="font-num text-[11px] text-[#64748B] truncate mt-0.5">
                        {uid || '未知账号'}
                      </div>
                    </div>
                  )}
                </button>
              </Dropdown>
            </div>
          </div>
        </Sider>

        <Layout className="flex-1 flex flex-col overflow-hidden bg-[#F5F7FA]">
          <Header
            className="flex items-center justify-between gap-4 border-b border-[#E5E9F0] bg-white/90 backdrop-blur-sm z-10 flex-shrink-0 flex-wrap"
            style={{ height: 'auto', minHeight: 72, lineHeight: 'normal', padding: '14px 24px' }}
          >
            <div ref={setGreetingEl} className="min-w-0 flex items-center" />

            <div className="flex items-center gap-3 flex-wrap justify-end">
              <div ref={setHeaderExtraEl} className="flex items-center gap-3 flex-wrap" />
              {activeNav.path !== '/dashboard' && (
                <Button
                  type="default"
                  icon={<CompassOutlined />}
                  onClick={() => navigate('/dashboard')}
                  className="h-10 px-4 rounded-full border-[#E5E9F0] bg-white text-[#475569] hover:text-[#111827] hidden sm:inline-flex items-center"
                >
                  返回概览
                </Button>
              )}
            </div>
          </Header>

          <Content className="water-canvas flex-1 overflow-y-auto p-6">
            {children ?? <Outlet />}
          </Content>
        </Layout>

        <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      </Layout>
    </AppShellContext.Provider>
  )
}

interface AppLayoutProps {
  title?: string
  greeting?: ReactNode
  headerExtra?: ReactNode
  siderExtra?: (collapsed: boolean) => ReactNode
  children: ReactNode
}

export default function AppLayout({
  title,
  greeting,
  headerExtra,
  siderExtra,
  children,
}: AppLayoutProps) {
  const { pathname } = useLocation()
  const shell = useContext(AppShellContext)
  const activeNav = getActiveNavigation(pathname)
  const pageTitle = title || activeNav.label

  useEffect(() => {
    document.title = `校园水务数字孪生平台 - ${pageTitle}`
  }, [pageTitle])

  if (!shell) {
    return (
      <AppShell>
        {children}
      </AppShell>
    )
  }

  const greetingNode = greeting ?? (
    <h1 className="text-lg font-semibold text-[#111827] leading-tight truncate m-0">
      {pageTitle}
    </h1>
  )

  return (
    <>
      {shell.greetingEl && createPortal(greetingNode, shell.greetingEl)}
      {shell.headerExtraEl && headerExtra && createPortal(headerExtra, shell.headerExtraEl)}
      {shell.siderExtraEl &&
        siderExtra &&
        createPortal(
          <div className="mt-4 pt-4 border-t border-[#E5E9F0]">{siderExtra(shell.collapsed)}</div>,
          shell.siderExtraEl
        )}
      {children}
    </>
  )
}
