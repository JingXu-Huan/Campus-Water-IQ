import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ConfigProvider, App as AntApp } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { antdTheme } from './theme/themeConfig'
import { useAuthStore } from './store/authStore'
import { AppShell } from './components/AppLayout'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import Monitoring from './pages/Monitoring'
import DigitalTwin from './pages/DigitalTwin'
import Repair from './pages/Repair'
import Help from './pages/Help'
import Reports from './pages/Reports'

function ProtectedShell() {
  const { token } = useAuthStore()
  if (!token) {
    return <Navigate to="/login" replace />
  }
  return <AppShell />
}

function App() {
  return (
    <ConfigProvider theme={antdTheme} locale={zhCN}>
      <AntApp>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route element={<ProtectedShell />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/monitoring" element={<Monitoring />} />
              <Route path="/digital-twin" element={<DigitalTwin />} />
              <Route path="/repair" element={<Repair />} />
              <Route path="/help" element={<Help />} />
              <Route path="/reports" element={<Reports />} />
            </Route>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AntApp>
    </ConfigProvider>
  )
}

export default App
