import { useState, useEffect, useRef } from 'react'
import { useNavigate, Link, useSearchParams } from 'react-router-dom'
import { Button, Input, Segmented, Alert, Divider, Card, Space, Badge } from 'antd'
import {
  MailOutlined,
  PhoneOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  GithubOutlined,
  WechatOutlined,
} from '@ant-design/icons'
import { Droplets } from 'lucide-react'
import { motion } from 'framer-motion'
import { useAuthStore } from '@/store/authStore'
import { authApi, SignInRequest, AuthResult } from '@/api/auth'

type LoginMethod = 'password' | 'email' | 'phone'

export default function Login() {
  const navigate = useNavigate()
  const setAuth = useAuthStore((state) => state.setAuth)

  const [loginMethod, setLoginMethod] = useState<LoginMethod>('password')
  const [identifier, setIdentifier] = useState('')
  const [credential, setCredential] = useState('')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [codeSending, setCodeSending] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const [error, setError] = useState('')
  const [searchParams] = useSearchParams()
  const oauthHandled = useRef(false)

  useEffect(() => {
    document.title = '校园水务数字孪生平台 - 登录'
    if (oauthHandled.current) return

    const githubCode = searchParams.get('github_code')
    const wechatCode = searchParams.get('wechat_code')
    const oauthError = searchParams.get('error')

    if (oauthError) {
      setError('OAuth 授权失败，请重试')
      oauthHandled.current = true
      window.history.replaceState({}, '', '/login')
      return
    }

    if (githubCode) {
      oauthHandled.current = true
      window.history.replaceState({}, '', '/login')
      setTimeout(() => handleOAuthLogin('GITHUB', githubCode), 0)
    } else if (wechatCode) {
      oauthHandled.current = true
      window.history.replaceState({}, '', '/login')
      setTimeout(() => handleOAuthLogin('WECHAT', wechatCode), 0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleOAuthLogin = async (type: 'GITHUB' | 'WECHAT', oauthCode: string) => {
    setLoading(true)
    setError('')
    try {
      const res = (await authApi.signIn({
        type,
        identifier: '',
        credential: oauthCode,
      })) as unknown as AuthResult
      const isOk = Boolean(res.success ?? res.isSuccess)
      if (isOk && res.token) {
        setAuth(res.token, res.uid || '', res.nickName || '', res.avatarURL || '')
        navigate('/dashboard')
      } else {
        setError('OAuth 登录失败，请重试')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OAuth 登录失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!identifier) {
      setError('请输入账号')
      return
    }
    if (loginMethod === 'email' && !code) {
      setError('请输入邮箱验证码')
      return
    }
    if (loginMethod !== 'email' && !credential) {
      setError('请输入密码')
      return
    }

    setLoading(true)
    try {
      const typeMap: Record<LoginMethod, SignInRequest['type']> = {
        password: 'PASSWORD',
        email: 'EMAIL',
        phone: 'PHONE',
      }

      const res = (await authApi.signIn({
        type: typeMap[loginMethod],
        identifier,
        credential: loginMethod === 'email' ? code : credential,
      })) as unknown as AuthResult

      const isOk = Boolean(res.success ?? res.isSuccess)
      if (isOk && res.token) {
        setAuth(res.token, res.uid || '', res.nickName || '', res.avatarURL || '')
        navigate('/dashboard')
      } else {
        setError('登录失败，请检查账号或密码')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  const handleSendCode = async () => {
    if (!identifier || !identifier.includes('@')) {
      setError('请输入有效的邮箱地址')
      return
    }

    setCodeSending(true)
    setError('')
    try {
      await authApi.sendEmailCode(identifier)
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
      setError(err instanceof Error ? err.message : '发送验证码失败')
    } finally {
      setCodeSending(false)
    }
  }

  const handleSocialLogin = async (provider: 'GITHUB' | 'WECHAT') => {
    if (provider === 'WECHAT') {
      setError('微信登录暂未开放，敬请期待！')
      return
    }

    try {
      const res = (await authApi.getGitHubAuthUrl()) as unknown as string
      if (res) window.location.href = res
    } catch {
      setError('GitHub 登录失败，请稍后重试')
    }
  }

  return (
    <div className="min-h-screen flex bg-[#F4F7F9]">
      {/* 左侧品牌视觉区：深海灰蓝低饱和渐变 */}
      <div
        className="hidden lg:flex lg:w-1/2 relative overflow-hidden"
        style={{
          background: 'linear-gradient(145deg, #172A3A 0%, #234962 52%, #2A6F8E 100%)',
        }}
      >
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-20 left-16 w-80 h-80 rounded-full bg-sky-200/10 blur-3xl" />
          <div className="absolute bottom-16 right-16 w-96 h-96 rounded-full bg-teal-200/10 blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] h-[360px] border border-white/10 rounded-full" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] h-[480px] border border-white/5 rounded-full" />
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
          <h1 className="text-3xl font-semibold tracking-wide text-center mb-3">
            校园水务数字孪生平台
          </h1>
          <p className="text-base text-slate-300 text-center max-w-md">
            低耗、精准、智能化的校园供水管网监测与决策中心
          </p>

          <div className="mt-12 grid grid-cols-3 gap-6 text-center">
            {[
              { title: '24h', desc: '连续在线监测' },
              { title: 'AI', desc: '趋势智能预测' },
              { title: 'Twin', desc: '设备数字孪生' },
            ].map((item) => (
              <div
                key={item.title}
                className="px-5 py-3.5 rounded-2xl bg-white/[0.06] border border-white/10"
              >
                <div className="text-xl font-semibold text-sky-100">{item.title}</div>
                <div className="text-xs text-slate-300 mt-1">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 右侧表单区 */}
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
            styles={{ body: { padding: '32px 28px' } }}
          >
            <div className="lg:hidden text-center mb-6">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary-50 border border-primary-100 mb-3">
                <Droplets className="w-7 h-7 text-primary-500" />
              </div>
              <h1 className="text-xl font-semibold text-slate-800">校园水务数字孪生平台</h1>
            </div>

            <div className="mb-6">
              <h2 className="text-2xl font-semibold text-slate-800 mb-1">欢迎回来</h2>
              <p className="text-sm text-slate-500">请选择登录方式并验证身份</p>
            </div>

            <Segmented
              block
              size="large"
              value={loginMethod}
              onChange={(val) => {
                setLoginMethod(val as LoginMethod)
                setError('')
              }}
              className="mb-6"
              options={[
                { label: '密码登录', value: 'password' },
                { label: '邮箱登录', value: 'email' },
                { label: '手机登录', value: 'phone' },
              ]}
            />

            <form onSubmit={handleSubmit}>
              <Space orientation="vertical" size="middle" className="w-full">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    {loginMethod === 'phone' ? '手机号' : loginMethod === 'email' ? '邮箱地址' : '账号 / UID'}
                  </label>
                  <Input
                    size="large"
                    prefix={
                      loginMethod === 'phone' ? (
                        <PhoneOutlined className="text-slate-400" />
                      ) : (
                        <MailOutlined className="text-slate-400" />
                      )
                    }
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={
                      loginMethod === 'phone'
                        ? '请输入手机号'
                        : loginMethod === 'email'
                        ? '请输入邮箱地址'
                        : '请输入 UID'
                    }
                  />
                </div>

                {loginMethod === 'email' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">验证码</label>
                    <div className="flex gap-2">
                      <Input
                        size="large"
                        prefix={<SafetyCertificateOutlined className="text-slate-400" />}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="请输入邮箱验证码"
                      />
                      <Button
                        size="large"
                        onClick={handleSendCode}
                        loading={codeSending}
                        disabled={countdown > 0 || !identifier.includes('@')}
                        className="flex-shrink-0"
                      >
                        {countdown > 0 ? `${countdown}s` : '获取验证码'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">密码</label>
                    <Input.Password
                      size="large"
                      prefix={<LockOutlined className="text-slate-400" />}
                      value={credential}
                      onChange={(e) => setCredential(e.target.value)}
                      placeholder="请输入密码"
                    />
                  </div>
                )}

                {error && <Alert type="error" title={error} showIcon />}

                <Button
                  type="primary"
                  htmlType="submit"
                  size="large"
                  block
                  loading={loading}
                  className="mt-1 font-medium"
                >
                  登录系统
                </Button>
              </Space>
            </form>

            <div className="mt-6 text-center text-sm">
              <span className="text-slate-500">还没有账号？</span>
              <Link to="/register" className="text-primary-500 hover:text-primary-600 font-medium ml-1">
                立即注册
              </Link>
            </div>

            <Divider plain className="!my-6">
              <span className="text-xs text-slate-400">其他登录方式</span>
            </Divider>

            <div className="flex justify-center gap-3">
              <Button
                icon={<GithubOutlined />}
                onClick={() => handleSocialLogin('GITHUB')}
                className="flex-1"
              >
                GitHub
              </Button>
              <Badge dot status="warning" offset={[-4, 4]} className="flex-1">
                <Button
                  block
                  icon={<WechatOutlined />}
                  onClick={() => handleSocialLogin('WECHAT')}
                  title="暂未开放"
                >
                  微信
                </Button>
              </Badge>
            </div>
          </Card>
        </motion.div>
      </div>
    </div>
  )
}
