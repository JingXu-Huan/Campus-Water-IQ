import { createApiClient } from './client'

const aiApiClient = createApiClient({
  timeout: 15000,
  defaultErrorMessage: '预测服务请求失败',
})

// 用水量预测结果
export interface UsageVO {
  campus: number
  usage: number
}

interface ResultEnvelope<T> {
  code?: string
  message?: string
  data: T
}

export const aiApi = {
  /**
   * 预测某校区明天的用水量（自动获取近七天数据）
   * @param campus 校区 (1=花园, 2=龙子湖, 3=江淮)
   */
  predictTomorrowWaterUsage: async (campus: number): Promise<UsageVO> => {
    const res = await aiApiClient.post<unknown, ResultEnvelope<UsageVO>>(
      '/ai/predictTomorrowWaterUsage',
      null,
      { params: { campus } }
    )
    return res.data
  },

  /**
   * 获取水质建议
   */
  getWaterQualitySuggestion: async (
    score: number,
    ph: number,
    ch: number,
    th: number
  ): Promise<string> => {
    const res = await aiApiClient.post<unknown, ResultEnvelope<string>>(
      '/ai/suggestionOfWater',
      null,
      { params: { score, ph, ch, th } }
    )
    return res.data
  },

  /**
   * 获取节水建议
   */
  getWaterSavingSuggestions: async (): Promise<string> => {
    const res = await aiApiClient.post<unknown, ResultEnvelope<string>>('/ai/suggestions')
    return res.data
  },

  /**
   * 获取设备水质合格率评价
   */
  getDeviceQualitySuggestion: async (): Promise<string> => {
    const res = await aiApiClient.get<unknown, ResultEnvelope<string>>('/ai/suggestionOfDevice')
    return res.data
  },

  /**
   * 与 AI 助手聊天（支持工具调用）
   */
  chatWithAgent: async (input: string): Promise<string> => {
    const res = await aiApiClient.post<unknown, ResultEnvelope<string>>(
      '/ai/chatWithAgent',
      null,
      { params: { input } }
    )
    return res.data
  },
}
