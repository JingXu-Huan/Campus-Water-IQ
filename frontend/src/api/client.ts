import axios, { AxiosInstance, AxiosRequestConfig } from 'axios'

/**
 * 从 localStorage 提取持久化 JWT Token
 */
export function getAuthToken(): string | null {
  try {
    const authData = localStorage.getItem('auth-storage')
    if (authData) {
      const parsed = JSON.parse(authData)
      return parsed.state?.token || parsed.token || null
    }
  } catch (e) {
    console.error('Failed to parse auth token:', e)
  }
  return null
}

/**
 * 统一创建带有 Bearer Token 拦截器的 Axios 实例
 */
export function createApiClient(options: {
  timeout?: number
  defaultErrorMessage?: string
  isFileUpload?: boolean
} = {}): AxiosInstance {
  const {
    timeout = 10000,
    defaultErrorMessage = '请求失败，请稍后重试',
    isFileUpload = false,
  } = options

  const config: AxiosRequestConfig = {
    baseURL: '/api',
    timeout,
    withCredentials: false,
  }

  if (!isFileUpload) {
    config.headers = { 'Content-Type': 'application/json' }
  }

  const client = axios.create(config)

  client.interceptors.request.use(
    (reqConfig) => {
      const token = getAuthToken()
      if (token) {
        reqConfig.headers.Authorization = `Bearer ${token}`
      }
      return reqConfig
    },
    (error) => Promise.reject(error)
  )

  client.interceptors.response.use(
    (response) => response.data,
    (error) => {
      const message = error.response?.data?.message || defaultErrorMessage
      return Promise.reject(new Error(message))
    }
  )

  return client
}
