import { useState, useMemo, useEffect, type ReactNode } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Button, Input, Segmented, Alert, Card, Space, Progress } from 'antd'
import {
  UserOutlined,
  MailOutlined,
  PhoneOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  SafetyOutlined,
  CrownOutlined,
  ArrowRightOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons'
import { Droplets } from 'lucide-react'
import { motion } from 'framer-motion'
import { authApi, SignUpResult } from '@/api/auth'
import { PALETTE } from '@/theme/themeConfig'

type RegisterMethod = 'email' | 'phone'

type UserRole = {
  value: number
  label: string
  desc: string
  icon: ReactNode
}

const ROLES: UserRole[] = [
  { value: 1, label: '普通用户', desc: '查看用水数据、提交报修', icon: <TeamOutlined /> },
  { value: 2, label: '运维人员', desc: '设备管理、参数配置', icon: <SafetyOutlined /> },
  { value: 3, label: '管理员', desc: '系统管理、全权限操作', icon: <CrownOutlined /> },
]

const getPasswordStrength = (
  password: string
): { percent: number; label: string; color: string } => {
  let strength = 0
  if (password.length >= 6) strength++
  if (password.length >= 8) strength++
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) strength++
  if (/\d/.test(password)) strength++
  if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) strength++

  if (strength <= 1) return { percent: 20, label: '较弱', color: PALETTE.danger }
  if (strength <= 2) return { percent: 45, label: '一般', color: PALETTE.warning }
  if (strength <= 3) return { percent: 70, label: '中等', color: PALETTE.brand }
  if (strength <= 4) return { percent: 85, label: '较强', color: PALETTE.teal }
  return { percent: 100, label: '安全', color: PALETTE.success }
}

export default function Register() {
  const navigate = useNavigate()

  useEffect(() => {
    document.title = '校园水务数字孪生平台 - 注册'
  }, [])

  const [registerMethod, setRegisterMethod] = useState<RegisterMethod>('email')
  const [identifier, setIdentifier] = useState('')
  const [credential, setCredential] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [nickname, setNickname] = useState('')
  const [code, setCode] = useState('')
  const [role, setRole] = useState<number>(1)
  const [loading, setLoading] = useState(false)
  const [sendingCode, setSendingCode] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const passwordStrength = useMemo(() => getPasswordStrength(credential), [credential])
  const passwordMatch = useMemo(
    () => (credential && confirmPwd ? credential === confirmPwd : null),
    [credential, confirmPwd]
  )

  const sendCode = async () => {
    if (!identifier) {
      setError('请先输入邮箱地址')
      return
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(identifier)) {
      setError('请输入有效的邮箱地址')
      return
    }

    setSendingCode(true)
    setError('')
    try {
      await authApi.sendSignUpEmailCode(identifier)
      setSuccess('验证码已发送到您的邮箱')
      setCountdown(60)
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer)
            return 0
          }
          return prev - 1
        })
      }, 1000)
    } catch (err) {
      setError(err instanceof Error ? err.message : '发送失败，请稍后重试')
    } finally {
      setSendingCode(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!nickname.trim() || nickname.trim().length < 2) {
      setError('请输入至少 2 个字符的昵称')
      return
    }
    if (!identifier) {
      setError('请输入邮箱地址')
      return
    }
    if (!code) {
      setError('请输入验证码')
      return
    }
    if (!credential || credential.length < 6) {
      setError('密码长度至少 6 位')
      return
    }
    if (credential !== confirmPwd) {
      setError('两次输入的密码不一致')
      return
    }

    setLoading(true)
    try {
      const res = (await authApi.signUp({
        type: registerMethod === 'email' ? 'MAIL_AND_CODE' : 'PHONE_AND_CODE',
        identifier,
        credential: code,
        pwd: credential,
        nickname: nickname.trim(),
        role,
      })) as unknown as SignUpResult

      const isOk = Boolean(res.success ?? res.isSuccess)
      if (isOk) {
        setSuccess('注册成功！正在跳转登录页面...')
        setTimeout(() => navigate('/login'), 1500)
      } else {
        setError(res.msg || '注册失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '注册失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex bg-[#F4F7F9]">
      {/* 左侧品牌区 */}
      <div
        className="hidden lg:flex lg:w-1/2 relative overflow-hidden"
        style={{
          background: 'linear-gradient(145deg, #172A3A 0%, #234962 52%, #2A6F8E 100%)',
        }}
      >
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-24 right-16 w-72 h-72 rounded-full bg-sky-200/10 blur-3xl" />
          <div className="absolute bottom-20 left-16 w-80 h-80 rounded-full bg-teal-200/10 blur-3xl" />
        </div>

        <div className="relative z-10 flex flex-col justify-center items-center w-full text-slate-100 p-12">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5 }}
            className="w-24 h-24 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-md flex items-center justify-center mb-8"
          >
            <Droplets className="w-12 h-12 text-sky-200" />
          </motion.div>
          <h1 className="text-3xl font-semibold tracking-wide text-center mb-3">加入智慧水务</h1>
          <p className="text-base text-slate-300 text-center max-w-md mb-10">
            创建账号，协同参与校园用水的监测、预测与高效运维
          </p>

          <div className="space-y-3.5 text-sm text-slate-200">
            {[
              '实时监测楼宇水表与水质传感器状态',
              'AI 模型辅助趋势预测与节水决策',
              '虚拟管网数字孪生参数仿真控制',
              '设备异常自动告警与工单闭环处理',
            ].map((item) => (
              <div key={item} className="flex items-center gap-3">
                <CheckCircleOutlined className="text-sky-300" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 右侧注册表单 */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-10">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-md"
        >
          <Card
            variant="outlined"
            className="soft-card rounded-3xl"
            styles={{ body: { padding: '24px 26px' } }}
          >
            <div className="mb-5">
              <h2 className="text-2xl font-semibold text-slate-800 mb-1">创建账号</h2>
              <p className="text-sm text-slate-500">填写基本信息完成注册</p>
            </div>

            <Segmented
              block
              size="large"
              value={registerMethod}
              onChange={(val) => setRegisterMethod(val as RegisterMethod)}
              className="mb-1.5"
              options={[
                { label: '邮箱注册', value: 'email' },
                { label: '手机注册 (开发中)', value: 'phone', disabled: true },
              ]}
            />
            <p className="text-xs text-slate-400 mb-5">目前仅开放邮箱验证码注册</p>

            <form onSubmit={handleSubmit}>
              <Space orientation="vertical" size="small" className="w-full">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">昵称</label>
                  <Input
                    size="large"
                    prefix={<UserOutlined className="text-slate-400" />}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="请输入昵称（至少 2 个字符）"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {registerMethod === 'email' ? '邮箱' : '手机号'}
                  </label>
                  <Input
                    size="large"
                    prefix={
                      registerMethod === 'email' ? (
                        <MailOutlined className="text-slate-400" />
                      ) : (
                        <PhoneOutlined className="text-slate-400" />
                      )
                    }
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="请输入邮箱地址"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">验证码</label>
                  <div className="flex gap-2">
                    <Input
                      size="large"
                      prefix={<SafetyCertificateOutlined className="text-slate-400" />}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="请输入验证码"
                    />
                    <Button
                      size="large"
                      onClick={sendCode}
                      loading={sendingCode}
                      disabled={countdown > 0 || !identifier.includes('@')}
                      className="flex-shrink-0"
                    >
                      {countdown > 0 ? `${countdown}s` : '获取验证码'}
                    </Button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">密码</label>
                  <Input.Password
                    size="large"
                    prefix={<LockOutlined className="text-slate-400" />}
                    value={credential}
                    onChange={(e) => setCredential(e.target.value)}
                    placeholder="请输入密码（至少 6 位）"
                  />
                  {credential && (
                    <div className="mt-2">
                      <Progress
                        percent={passwordStrength.percent}
                        strokeColor={passwordStrength.color}
                        railColor="#E2E8F0"
                        size="small"
                        showInfo={false}
                      />
                      <div className="flex justify-between text-xs mt-0.5">
                        <span style={{ color: passwordStrength.color }}>
                          密码强度：{passwordStrength.label}
                        </span>
                        <span className="text-slate-400">建议包含大小写字母、数字与符号</span>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">确认密码</label>
                  <Input.Password
                    size="large"
                    prefix={<LockOutlined className="text-slate-400" />}
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    placeholder="请再次输入密码"
                    status={passwordMatch === false ? 'error' : undefined}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-2">选择角色</label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {ROLES.map((r) => {
                      const active = role === r.value
                      return (
                        <button
                          key={r.value}
                          type="button"
                          onClick={() => setRole(r.value)}
                          className={`flex flex-col items-center justify-center p-3 rounded-xl border transition-all ${
                            active
                              ? 'border-primary-500 bg-primary-50 text-primary-700'
                              : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 text-slate-600'
                          }`}
                        >
                          <span className={`text-lg mb-1 ${active ? 'text-primary-500' : 'text-slate-400'}`}>
                            {r.icon}
                          </span>
                          <span className="text-xs font-medium">{r.label}</span>
                        </button>
                      )
                    })}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {ROLES.find((r) => r.value === role)?.desc}
                  </p>
                </div>

                {error && <Alert type="error" title={error} showIcon />}
                {success && <Alert type="success" title={success} showIcon />}

                <Button
                  type="primary"
                  htmlType="submit"
                  size="large"
                  block
                  loading={loading}
                  icon={<ArrowRightOutlined />}
                  iconPlacement="end"
                >
                  完成注册
                </Button>
              </Space>
            </form>

            <div className="mt-6 text-center text-sm">
              <span className="text-slate-500">已有账号？</span>
              <Link to="/login" className="text-primary-500 hover:text-primary-600 font-medium ml-1">
                立即登录
              </Link>
            </div>
          </Card>
        </motion.div>
      </div>
    </div>
  )
}
