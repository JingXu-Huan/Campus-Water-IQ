import axios from 'axios'
import { getAuthToken } from './client'

const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use(
  (config) => {
    const token = getAuthToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

api.interceptors.response.use(
  (response) => {
    const data = response.data
    if (data.code && data.code !== '00000' && data.code !== '200') {
      return Promise.reject(new Error(data.message || '请求失败'))
    }
    return data
  },
  (error) => {
    const message = error.response?.data?.message || '请求失败，请稍后重试'
    return Promise.reject(new Error(message))
  }
)

export type RepairStatus = 'DRAFT' | 'CONFIRMED' | 'PROCESSING' | 'DONE' | 'CANCELLED'

export interface RepairOrder {
  id: string
  deviceCode: string
  reportName: string
  contactInfo: string
  desc: string
  severity: number
  status: RepairStatus
  remark: string
  createdAt: string
  updatedAt: string
}

export const statusColors: Record<RepairStatus, { bg: string; text: string; antColor: string }> = {
  DRAFT: { bg: 'bg-slate-100', text: 'text-slate-600', antColor: 'default' },
  CONFIRMED: { bg: 'bg-sky-50', text: 'text-sky-700', antColor: 'processing' },
  PROCESSING: { bg: 'bg-amber-50', text: 'text-amber-700', antColor: 'warning' },
  DONE: { bg: 'bg-emerald-50', text: 'text-emerald-700', antColor: 'success' },
  CANCELLED: { bg: 'bg-rose-50', text: 'text-rose-700', antColor: 'error' },
}

export const statusLabels: Record<RepairStatus, string> = {
  DRAFT: '草稿',
  CONFIRMED: '已确认',
  PROCESSING: '处理中',
  DONE: '已完成',
  CANCELLED: '已取消',
}

export const severityLabels: Record<number, string> = {
  1: '轻微',
  2: '一般',
  3: '严重',
  4: '紧急',
}

export const severityColors: Record<number, { bg: string; text: string; antColor: string }> = {
  1: { bg: 'bg-emerald-50', text: 'text-emerald-700', antColor: 'success' },
  2: { bg: 'bg-sky-50', text: 'text-sky-700', antColor: 'blue' },
  3: { bg: 'bg-amber-50', text: 'text-amber-700', antColor: 'warning' },
  4: { bg: 'bg-rose-50', text: 'text-rose-700', antColor: 'error' },
}

export interface UserReportDTO {
  deviceCode: string
  contactInfo?: string
  desc?: string
  severity?: number
  reportName?: string
  status?: RepairStatus
}

export interface CampusWarning {
  id: string
  deviceCode: string
  eventDesc: string
  eventLevel: string
  deviceType: string
  eventTime: string
}

export const repairApi = {
  report: (data: UserReportDTO) =>
    api.post<{ code: string; data: boolean }>('/user-report/report', data),

  getByStatus: (status: RepairStatus, pageNum = 1, pageSize = 10) =>
    api.get<{ code: string; data: RepairOrder[] }>('/operations/listByStatus', {
      params: { status, pageNum, pageSize },
    }),

  changeStatus: (status: RepairStatus, deviceReservationId: string) =>
    api.get<{ code: string; data: boolean }>('/operations/changeStatus', {
      params: { status, deviceReservationId },
    }),

  getUnclosedCount: () =>
    api.get<{ code: string; data: number }>('/operations/getAllUnClosedNums'),

  getCampusWarnings: async (campus: number): Promise<CampusWarning[]> => {
    try {
      const res = await api.get<{ data?: CampusWarning[] }>('/operations/getCampusWarings', {
        params: { campus },
      })
      return (res as unknown as { data?: CampusWarning[] })?.data ?? (res as unknown as CampusWarning[]) ?? []
    } catch (error) {
      console.error('获取校园告警失败:', error)
      return []
    }
  },
}

export default repairApi
