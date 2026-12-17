import { useState, useEffect } from 'react'
import {
  Card,
  Table,
  Tag,
  Button,
  Segmented,
  Modal,
  Input,
  Radio,
  Empty,
  Space,
  Avatar,
  App as AntApp,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  ReloadOutlined,
  PlusOutlined,
  AlertOutlined,
  ClockCircleOutlined,
  SyncOutlined,
  CheckCircleOutlined,
  EditOutlined,
} from '@ant-design/icons'
import {
  repairApi,
  RepairOrder,
  RepairStatus,
  statusLabels,
  statusColors,
  severityLabels,
  severityColors,
  UserReportDTO,
} from '@/api/repair'
import AppLayout from '@/components/AppLayout'
import MetricCard from '@/components/MetricCard'
import { PALETTE } from '@/theme/themeConfig'

const STATUS_OPTIONS: { value: RepairStatus; label: string }[] = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'DONE', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' },
]

export default function Repair() {
  const { message: msgApi } = AntApp.useApp()

  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [repairOrders, setRepairOrders] = useState<RepairOrder[]>([])
  const [selectedStatus, setSelectedStatus] = useState<RepairStatus | 'ALL'>('ALL')
  const [unclosedCount, setUnclosedCount] = useState(0)

  const [showStatusModal, setShowStatusModal] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<RepairOrder | null>(null)
  const [newStatus, setNewStatus] = useState<RepairStatus>('CONFIRMED')
  const [updating, setUpdating] = useState(false)

  const [reportForm, setReportForm] = useState<UserReportDTO>({
    deviceCode: '',
    contactInfo: '',
    desc: '',
    severity: 2,
    reportName: '',
    status: 'DRAFT',
  })
  const [submitting, setSubmitting] = useState(false)

  const fetchRepairOrders = async () => {
    setLoading(true)
    try {
      if (selectedStatus === 'ALL') {
        const allOrders: RepairOrder[] = []
        for (const status of ['DRAFT', 'CONFIRMED', 'PROCESSING', 'DONE', 'CANCELLED'] as RepairStatus[]) {
          try {
            const res = (await repairApi.getByStatus(status, 1, 100)) as unknown as {
              data?: RepairOrder[]
            }
            if (res?.data) {
              allOrders.push(...res.data)
            }
          } catch (e) {
            console.error(`获取${status}状态报修单失败:`, e)
          }
        }
        allOrders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        setRepairOrders(allOrders)
      } else {
        const res = (await repairApi.getByStatus(selectedStatus, 1, 100)) as unknown as {
          data?: RepairOrder[]
        }
        setRepairOrders(res?.data || [])
      }
    } catch (error) {
      console.error('获取报修单失败:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchUnclosedCount = async () => {
    try {
      const res = (await repairApi.getUnclosedCount()) as unknown as { data?: number }
      setUnclosedCount(res?.data || 0)
    } catch (error) {
      console.error('获取未解决数量失败:', error)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await Promise.all([fetchRepairOrders(), fetchUnclosedCount()])
    setRefreshing(false)
  }

  useEffect(() => {
    handleRefresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStatus])

  const handleOpenStatusModal = (order: RepairOrder) => {
    setSelectedOrder(order)
    setNewStatus(order.status)
    setShowStatusModal(true)
  }

  const handleChangeStatus = async () => {
    if (!selectedOrder) return
    setUpdating(true)
    try {
      await repairApi.changeStatus(newStatus, selectedOrder.id)
      setShowStatusModal(false)
      msgApi.success('报修单状态已更新')
      handleRefresh()
    } catch (error) {
      msgApi.error(error instanceof Error ? error.message : '状态修改失败，请稍后重试')
    } finally {
      setUpdating(false)
    }
  }

  const handleSubmitReport = async () => {
    if (!reportForm.deviceCode.trim()) {
      msgApi.warning('请输入设备编号')
      return
    }
    if (!reportForm.desc?.trim()) {
      msgApi.warning('请输入故障描述')
      return
    }
    setSubmitting(true)
    try {
      await repairApi.report(reportForm)
      setShowAddModal(false)
      msgApi.success('报修提交成功，运维人员会尽快处理')
      setReportForm({
        deviceCode: '',
        contactInfo: '',
        desc: '',
        severity: 2,
        reportName: '',
        status: 'DRAFT',
      })
      handleRefresh()
    } catch (error) {
      msgApi.error(error instanceof Error ? error.message : '提交失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  const columns: ColumnsType<RepairOrder> = [
    {
      title: '设备编号',
      dataIndex: 'deviceCode',
      key: 'deviceCode',
      render: (code: string) => (
        <Tag className="font-mono text-xs m-0 px-2.5 py-0.5 bg-slate-100 border-slate-200 text-slate-700">
          {code}
        </Tag>
      ),
    },
    {
      title: '报修人',
      dataIndex: 'reportName',
      key: 'reportName',
      render: (name: string) => (
        <Space size="small">
          <Avatar size="small" style={{ backgroundColor: PALETTE.brand }}>
            {name?.charAt(0) || '?'}
          </Avatar>
          <span className="text-slate-700 font-medium">{name || '匿名'}</span>
        </Space>
      ),
    },
    {
      title: '联系方式',
      dataIndex: 'contactInfo',
      key: 'contactInfo',
      render: (text: string) => <span className="text-slate-600">{text || '-'}</span>,
    },
    {
      title: '故障描述',
      dataIndex: 'desc',
      key: 'desc',
      ellipsis: true,
      render: (desc: string) => <span className="text-slate-600">{desc}</span>,
    },
    {
      title: '严重程度',
      dataIndex: 'severity',
      key: 'severity',
      render: (sev: number) => (
        <Tag color={severityColors[sev]?.antColor || 'default'} className="m-0">
          {severityLabels[sev] || '未知'}
        </Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: RepairStatus) => (
        <Tag color={statusColors[status]?.antColor || 'default'} className="m-0">
          {statusLabels[status] || status}
        </Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: string) => (
        <span className="text-xs text-slate-500">
          {date ? new Date(date).toLocaleString('zh-CN') : '-'}
        </span>
      ),
    },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Button
          size="small"
          type="link"
          icon={<EditOutlined />}
          onClick={() => handleOpenStatusModal(record)}
        >
          修改状态
        </Button>
      ),
    },
  ]

  return (
    <AppLayout
      headerExtra={
        <Space size="small">
          <Button icon={<ReloadOutlined spin={refreshing} />} onClick={handleRefresh}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowAddModal(true)}>
            添加报修
          </Button>
        </Space>
      }
    >
      <div className="space-y-5">
        {/* 统计卡片 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            title="待确认报修"
            icon={<AlertOutlined />}
            tone="danger"
            value={unclosedCount}
            unit="单"
          />
          <MetricCard
            title="已确认待处理"
            icon={<ClockCircleOutlined />}
            tone="brand"
            value={repairOrders.filter((o) => o.status === 'CONFIRMED').length}
            unit="单"
          />
          <MetricCard
            title="正在处理"
            icon={<SyncOutlined />}
            tone="warning"
            value={repairOrders.filter((o) => o.status === 'PROCESSING').length}
            unit="单"
          />
          <MetricCard
            title="已完成"
            icon={<CheckCircleOutlined />}
            tone="success"
            value={repairOrders.filter((o) => o.status === 'DONE').length}
            unit="单"
          />
        </div>

        {/* 状态筛选与列表 */}
        <Card variant="outlined" className="soft-card rounded-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <span className="text-base font-semibold text-slate-800">报修工单列表</span>
            <Segmented
              value={selectedStatus}
              onChange={(val) => setSelectedStatus(val as RepairStatus | 'ALL')}
              options={[
                { label: '全部', value: 'ALL' },
                ...STATUS_OPTIONS.map((o) => ({ label: o.label, value: o.value })),
              ]}
            />
          </div>

          <Table<RepairOrder>
            rowKey="id"
            columns={columns}
            dataSource={repairOrders}
            loading={loading}
            pagination={{ pageSize: 10, showSizeChanger: false }}
            scroll={{ x: 860 }}
            locale={{
              emptyText: (
                <Empty
                  image={<CheckCircleOutlined style={{ fontSize: 42, color: PALETTE.success }} />}
                  styles={{
                    image: {
                      height: 52,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 12,
                    },
                  }}
                  description="暂无匹配的报修单，设备运行平稳"
                />
              ),
            }}
          />
        </Card>
      </div>

      {/* 修改状态弹窗 */}
      <Modal
        open={showStatusModal}
        onCancel={() => setShowStatusModal(false)}
        onOk={handleChangeStatus}
        confirmLoading={updating}
        okButtonProps={{ disabled: newStatus === selectedOrder?.status }}
        okText="确认修改"
        cancelText="取消"
        title="修改报修单状态"
        width={440}
      >
        {selectedOrder && (
          <div className="space-y-4 pt-2">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-xs text-slate-400">设备编号</div>
              <div className="font-mono text-base font-semibold text-slate-800 mt-0.5">
                {selectedOrder.deviceCode}
              </div>
              <div className="text-xs text-slate-500 mt-2">故障描述：{selectedOrder.desc}</div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-600 mb-2">选择新状态</div>
              <Radio.Group
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                optionType="button"
                buttonStyle="solid"
                className="w-full grid grid-cols-3 gap-2"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <Radio.Button key={opt.value} value={opt.value} className="text-center rounded-lg">
                    {opt.label}
                  </Radio.Button>
                ))}
              </Radio.Group>
            </div>
          </div>
        )}
      </Modal>

      {/* 添加报修弹窗 */}
      <Modal
        open={showAddModal}
        onCancel={() => setShowAddModal(false)}
        onOk={handleSubmitReport}
        confirmLoading={submitting}
        okButtonProps={{ disabled: !reportForm.deviceCode || !reportForm.desc }}
        okText="提交报修"
        cancelText="取消"
        title="提交设备报修"
        width={460}
      >
        <div className="space-y-4 pt-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              设备编号 <span className="text-rose-500">*</span>
            </label>
            <Input
              value={reportForm.deviceCode}
              onChange={(e) => setReportForm({ ...reportForm, deviceCode: e.target.value })}
              placeholder="例如 120103003"
            />
            <p className="mt-1 text-[11px] text-slate-400">请输入平台已登记的 9 位设备编号</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">报修人</label>
              <Input
                value={reportForm.reportName}
                onChange={(e) => setReportForm({ ...reportForm, reportName: e.target.value })}
                placeholder="姓名"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">联系方式</label>
              <Input
                value={reportForm.contactInfo}
                onChange={(e) => setReportForm({ ...reportForm, contactInfo: e.target.value })}
                placeholder="联系电话"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              故障描述 <span className="text-rose-500">*</span>
            </label>
            <Input.TextArea
              rows={3}
              value={reportForm.desc}
              onChange={(e) => setReportForm({ ...reportForm, desc: e.target.value })}
              placeholder="请简要描述设备故障情况"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-2">严重程度</label>
            <Segmented
              block
              value={reportForm.severity}
              onChange={(val) => setReportForm({ ...reportForm, severity: Number(val) })}
              options={[
                { label: '轻微', value: 1 },
                { label: '一般', value: 2 },
                { label: '严重', value: 3 },
                { label: '紧急', value: 4 },
              ]}
            />
          </div>
        </div>
      </Modal>
    </AppLayout>
  )
}
