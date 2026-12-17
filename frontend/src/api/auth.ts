import { createApiClient } from './client'

const api = createApiClient()
const fileApi = createApiClient({ timeout: 30000, isFileUpload: true })

export interface SignInRequest {
  type: 'PASSWORD' | 'PHONE' | 'EMAIL' | 'WECHAT' | 'QQ' | 'GITHUB'
  identifier: string
  credential: string
}

export interface SignUpRequest {
  type: 'PHONE_AND_CODE' | 'MAIL_AND_CODE' | 'GITHUB_OAUTH'
  identifier: string
  credential: string
  pwd: string
  nickname: string
  role: number
}

export interface AuthResult {
  success?: boolean
  isSuccess?: boolean
  uid?: string
  token?: string
  nickName?: string
  avatarURL?: string
}

export interface SignUpResult {
  success?: boolean
  isSuccess?: boolean
  uid?: string
  nickName?: string
  msg?: string
}

export interface UserProfile {
  uid: string
  nickName: string
  avatar?: string
  email?: string
  phone?: string
}

export interface UpdateNicknameRequest {
  nickname: string
}

export interface UpdatePasswordRequest {
  oldPassword: string
  newPassword: string
}

export interface UpdateAvatarRequest {
  avatar: string
}

export const authApi = {
  signIn: (data: SignInRequest) => api.post<AuthResult>('/auth/signin', data),

  signUp: (data: SignUpRequest) => api.put<SignUpResult>('/signup', data),

  sendEmailCode: (toEmail: string) =>
    api.post('/auth/send-code', { toEmail }),

  sendPhoneCode: (phoneNum: string) =>
    api.post('/auth/send-phone-code', { phoneNum }),

  sendSignUpEmailCode: (toEmail: string) =>
    api.post('/signup/send-code', { toEmail }),

  getGitHubAuthUrl: () => api.get<string>('/auth/github/authorize'),

  getWeChatAuthUrl: () => api.get<string>('/auth/wechat/authorize'),

  getUserProfile: () => api.get<UserProfile>('/user/profile'),

  updateNickname: (newName: string, uid: string) =>
    api.post('/user/changeNickName', {}, { params: { newName, uid } }),

  updatePassword: (data: UpdatePasswordRequest) =>
    api.put('/user/password', data),

  updateAvatar: (data: UpdateAvatarRequest) =>
    api.put('/user/avatar', data),

  uploadAvatar: (file: File, uid: string) => {
    const formData = new FormData()
    formData.append('image', file)
    formData.append('uid', uid)
    return fileApi.post('/user/avatar', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    })
  },

  getAvatar: (uid: string) => api.get<string>('/user/getAvatat', { params: { uid } }),
}

export default api
