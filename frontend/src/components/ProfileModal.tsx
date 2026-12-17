import { useState, useEffect } from 'react'
import { Modal, Tabs, Input, Button, Avatar, Upload, Alert, Space } from 'antd'
import { UserOutlined, CameraOutlined, LockOutlined, CheckOutlined } from '@ant-design/icons'
import { useAuthStore } from '@/store/authStore'
import { authApi } from '@/api/auth'

interface ProfileModalProps {
  open: boolean
  onClose: () => void
}

export default function ProfileModal({ open, onClose }: ProfileModalProps) {
  const { uid, nickname, avatar, updateProfile } = useAuthStore()
  const [activeTab, setActiveTab] = useState('info')
  const [editingNickname, setEditingNickname] = useState('')
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    if (open) {
      setEditingNickname(nickname || '')
      setOldPassword('')
      setNewPassword('')
      setFeedback(null)
    }
  }, [open, nickname])

  const handleUpdateNickname = async () => {
    if (!editingNickname.trim()) {
      setFeedback({ type: 'error', text: '昵称不能为空' })
      return
    }
    setLoading(true)
    setFeedback(null)
    try {
      await authApi.updateNickname(editingNickname.trim(), uid || '')
      updateProfile(editingNickname.trim())
      setFeedback({ type: 'success', text: '昵称更新成功' })
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : '更新失败',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleUpdatePassword = async () => {
    if (!oldPassword || !newPassword) {
      setFeedback({ type: 'error', text: '请填写完整密码信息' })
      return
    }
    if (newPassword.length < 6) {
      setFeedback({ type: 'error', text: '新密码至少 6 位' })
      return
    }
    setLoading(true)
    setFeedback(null)
    try {
      await authApi.updatePassword({ oldPassword, newPassword })
      setOldPassword('')
      setNewPassword('')
      setFeedback({ type: 'success', text: '密码更新成功' })
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : '更新失败',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleAvatarUpload = async (file: File) => {
    setLoading(true)
    setFeedback(null)
    try {
      const uidStr = uid || ''
      await authApi.uploadAvatar(file, uidStr)
      const res = (await authApi.getAvatar(uidStr)) as unknown as { data?: string }
      if (res?.data) {
        updateProfile(undefined, res.data)
      }
      setFeedback({ type: 'success', text: '头像更新成功' })
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : '上传头像失败',
      })
    } finally {
      setLoading(false)
    }
    return false
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      title="个人中心"
      width={440}
      destroyOnHidden
    >
      <div className="flex flex-col items-center py-4">
        <div className="relative">
          <Avatar
            size={80}
            src={avatar || undefined}
            icon={<UserOutlined />}
            className="bg-primary-500 border-2 border-slate-200"
          />
          <Upload
            accept="image/*"
            showUploadList={false}
            beforeUpload={handleAvatarUpload}
            disabled={loading}
          >
            <Button
              type="primary"
              shape="circle"
              size="small"
              icon={<CameraOutlined />}
              className="absolute bottom-0 right-0 shadow-sm"
              aria-label="更换头像"
            />
          </Upload>
        </div>
        <p className="mt-2.5 text-xs text-slate-400">点击相机图标更换头像</p>
      </div>

      {feedback && (
        <Alert
          type={feedback.type}
          title={feedback.text}
          showIcon
          className="mb-4"
        />
      )}

      <Tabs
        activeKey={activeTab}
        onChange={(key) => {
          setActiveTab(key)
          setFeedback(null)
        }}
        centered
        items={[
          {
            key: 'info',
            label: '基本信息',
            children: (
              <Space orientation="vertical" size="middle" className="w-full pt-2">
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1.5">用户昵称</div>
                  <Input
                    prefix={<UserOutlined className="text-slate-400" />}
                    value={editingNickname}
                    onChange={(e) => setEditingNickname(e.target.value)}
                    placeholder="请输入新昵称"
                  />
                </div>
                <Button
                  type="primary"
                  block
                  icon={<CheckOutlined />}
                  loading={loading}
                  onClick={handleUpdateNickname}
                >
                  保存昵称
                </Button>
              </Space>
            ),
          },
          {
            key: 'password',
            label: '修改密码',
            children: (
              <Space orientation="vertical" size="middle" className="w-full pt-2">
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1.5">当前密码</div>
                  <Input.Password
                    prefix={<LockOutlined className="text-slate-400" />}
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder="请输入当前密码"
                  />
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1.5">新密码</div>
                  <Input.Password
                    prefix={<LockOutlined className="text-slate-400" />}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="请输入新密码（至少 6 位）"
                  />
                </div>
                <Button
                  type="primary"
                  block
                  icon={<CheckOutlined />}
                  loading={loading}
                  onClick={handleUpdatePassword}
                >
                  修改密码
                </Button>
              </Space>
            ),
          },
        ]}
      />
    </Modal>
  )
}
