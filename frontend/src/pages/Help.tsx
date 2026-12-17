import { useState } from 'react'
import { Card, Input, Collapse, Empty, Space, Typography } from 'antd'
import {
  QuestionCircleOutlined,
  PhoneOutlined,
  MailOutlined,
  CustomerServiceOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import AppLayout from '@/components/AppLayout'
import { PALETTE } from '@/theme/themeConfig'

const { Paragraph } = Typography

const FAQS = [
  {
    category: '账号问题',
    questions: [
      {
        question: '如何登录系统？',
        answer:
          '在登录页面选择密码、邮箱验证码或手机登录方式，完成身份校验即可进入系统。如果忘记密码，请联系管理员重置。',
      },
      {
        question: '如何修改个人头像？',
        answer: '点击左下角用户栏打开“个人中心”，点击头像右下角相机图标即可上传并更换头像。',
      },
      {
        question: '如何修改登录密码？',
        answer: '进入“个人中心”并切换到“修改密码”标签页，输入当前密码与新密码后保存即可。',
      },
    ],
  },
  {
    category: '校区管理',
    questions: [
      {
        question: '如何切换校区？',
        answer: '在左侧边栏“切换校区”列表中点击对应校区即可切换，当前选中校区会高亮显示。',
      },
      {
        question: '各校区有什么区别？',
        answer:
          '系统管理花园校区、龙子湖校区与江淮校区，三个校区的设备拓扑、用水统计与告警记录均独立核算。',
      },
    ],
  },
  {
    category: '设备管理',
    questions: [
      {
        question: '设备离线了怎么办？',
        answer: '设备离线可能是网络波动或设备异常。请排查供电与网关连接，必要时在“报修管理”中登记工单。',
      },
      {
        question: '如何查看设备实时状态？',
        answer: '在“实时监测”页面选择对应校区和楼宇，即可查看各楼层与房间的流量、水压、水温及水质数据。',
      },
      {
        question: '水表数据异常如何处理？',
        answer: '在仪表盘“最近告警”中确认异常设备编码与描述，并核查是否存在漏水或传感器漂移。',
      },
    ],
  },
  {
    category: '数据报表',
    questions: [
      {
        question: '用水量数据从哪里来？',
        answer: '数据来自各校区部署的智能水表与水质传感器，通过物联网关采集并写入时序数据库。',
      },
      {
        question: '如何导出用水报表？',
        answer: '在“数据报表”页面搜索或选择设备编码，点击“导出 Excel 数据报表”即可下载原始记录。',
      },
    ],
  },
  {
    category: '报修管理',
    questions: [
      {
        question: '如何提交报修？',
        answer: '进入“报修管理”页面，点击右上角“添加报修”按钮，填写设备编号、故障描述和严重程度后提交。',
      },
      {
        question: '报修状态如何流转？',
        answer: '运维人员可在工单列表中点击“修改状态”，按草稿、已确认、处理中、已完成进行流转。',
      },
    ],
  },
]

const CONTACTS = [
  { icon: <PhoneOutlined />, title: '服务热线', content: '400-888-8888', desc: '工作日 8:00 - 18:00' },
  {
    icon: <MailOutlined />,
    title: '技术支持邮箱',
    content: 'support@water-campus.edu.cn',
    desc: '24 小时内响应',
  },
  {
    icon: <CustomerServiceOutlined />,
    title: '运维值班台',
    content: '后勤水电运维中心',
    desc: '工作日 9:00 - 17:00',
  },
]

export default function Help() {
  const [searchKeyword, setSearchKeyword] = useState('')

  const filteredFaqs = searchKeyword.trim()
    ? FAQS.map((cat) => ({
        ...cat,
        questions: cat.questions.filter(
          (q) =>
            q.question.toLowerCase().includes(searchKeyword.toLowerCase()) ||
            q.answer.toLowerCase().includes(searchKeyword.toLowerCase())
        ),
      })).filter((cat) => cat.questions.length > 0)
    : FAQS

  return (
    <AppLayout>
      <div className="max-w-4xl mx-auto space-y-5">
        <Card variant="outlined" className="soft-card rounded-2xl">
          <Space className="mb-4">
            <QuestionCircleOutlined style={{ fontSize: 22, color: PALETTE.brand }} />
            <div>
              <h3 className="text-lg font-semibold text-slate-800">常见问题与使用指南</h3>
              <p className="text-xs text-slate-500">输入关键词快速检索操作说明</p>
            </div>
          </Space>
          <Input
            size="large"
            allowClear
            prefix={<SearchOutlined className="text-slate-400" />}
            placeholder="搜索问题关键词，例如：报修、离线、导出..."
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
          />
        </Card>

        {filteredFaqs.length === 0 ? (
          <Card variant="outlined" className="soft-card rounded-2xl">
            <Empty description="未找到匹配的帮助条目" />
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredFaqs.map((category) => (
              <Card
                key={category.category}
                variant="outlined"
                title={<span className="text-sm font-semibold text-slate-700">{category.category}</span>}
                className="soft-card rounded-2xl"
                styles={{ body: { padding: 0 } }}
              >
                <Collapse
                  ghost
                  accordion
                  items={category.questions.map((item, idx) => ({
                    key: `${category.category}-${idx}`,
                    label: <span className="font-medium text-slate-700">{item.question}</span>,
                    children: (
                      <Paragraph className="!mb-0 text-sm text-slate-600 leading-relaxed">
                        {item.answer}
                      </Paragraph>
                    ),
                  }))}
                />
              </Card>
            ))}
          </div>
        )}

        <Card
          variant="outlined"
          title={<span className="text-base font-semibold text-slate-800">联系运维支持</span>}
          className="soft-card rounded-2xl"
        >
          <p className="text-xs text-slate-500 mb-4">
            如在排查过程中仍遇到问题，可通过以下方式联系校园水务技术团队：
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {CONTACTS.map((contact) => (
              <div
                key={contact.title}
                className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/80 border border-slate-200/70"
              >
                <div className="w-9 h-9 rounded-lg bg-primary-50 text-primary-500 flex items-center justify-center flex-shrink-0">
                  {contact.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-800">{contact.title}</div>
                  <div className="text-xs text-primary-600 font-medium mt-0.5 truncate">
                    {contact.content}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">{contact.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </AppLayout>
  )
}
