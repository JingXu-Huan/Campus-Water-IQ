import { useId } from 'react'
import { LayoutGroup, motion } from 'framer-motion'

export interface ElasticOption<T extends string> {
  value: T
  label: string
}

interface ElasticSegmentedProps<T extends string> {
  options: ElasticOption<T>[]
  value: T
  onChange: (value: T) => void
  size?: 'sm' | 'md'
  tone?: 'light' | 'dark'
  className?: string
  optionClassName?: string
}

/**
 * 弹性胶囊分段滑块：通过 Framer Motion layoutId + 弹簧物理插值，
 * 实现宽度自适应与带轻微回弹的胶囊滑动反馈。
 */
export default function ElasticSegmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  tone = 'light',
  className = '',
  optionClassName = '',
}: ElasticSegmentedProps<T>) {
  const layoutId = useId()
  const isDark = tone === 'dark'

  const trackCls =
    size === 'md'
      ? `h-10 p-1 rounded-full inline-flex items-center relative ${
          isDark
            ? 'bg-[#192D4A] border border-[#284268]'
            : 'bg-[#F1F5F9] border border-[#E2E8F0]'
        }`
      : `p-0.5 rounded-full inline-flex items-center relative ${
          isDark
            ? 'bg-[#192D4A] border border-[#284268]'
            : 'bg-[#F1F5F9] border border-[#E2E8F0]'
        }`

  const btnCls =
    size === 'md'
      ? 'h-8 px-3.5 text-xs'
      : 'px-2.5 py-1 text-[11px]'

  return (
    <LayoutGroup id={layoutId}>
      <div className={`${trackCls} ${className}`} role="tablist">
        {options.map((option) => {
          const active = option.value === value
          return (
            <motion.button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={active}
              whileTap={{ scale: 0.94 }}
              onClick={() => onChange(option.value)}
              className={`relative rounded-full font-medium transition-colors select-none cursor-pointer focus:outline-none ${btnCls} ${
                active
                  ? 'text-white'
                  : isDark
                  ? 'text-[#94A3B8] hover:text-white'
                  : 'text-[#64748B] hover:text-[#111827]'
              } ${optionClassName}`}
            >
              {active && (
                <motion.span
                  layoutId={`${layoutId}-pill`}
                  transition={{
                    type: 'spring',
                    stiffness: 480,
                    damping: 28,
                    mass: 0.85,
                  }}
                  className="absolute inset-0 rounded-full bg-[#2568D4] shadow-xs"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10">{option.label}</span>
            </motion.button>
          )
        })}
      </div>
    </LayoutGroup>
  )
}
