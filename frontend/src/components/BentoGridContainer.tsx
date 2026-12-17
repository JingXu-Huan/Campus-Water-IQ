import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { LayoutGroup, motion } from 'framer-motion'
import {
  SIZE_PRESETS,
  CARD_TITLES,
  matchPresetBySpan,
  type CardId,
  type SizePresetKey,
  type DashboardCardLayout,
} from './bentoLayout'

const ROW_UNIT_HEIGHT = 156
const GRID_GAP = 20

interface ActiveDragState {
  id: CardId
  pointerX: number
  pointerY: number
  offsetX: number
  offsetY: number
  width: number
  height: number
}

interface PendingDragState {
  id: CardId
  startX: number
  startY: number
  offsetX: number
  offsetY: number
  width: number
  height: number
}

interface ResizeState {
  id: CardId
  startX: number
  startY: number
  startWidth: number
  startHeight: number
  currentWidth: number
  currentHeight: number
  originLeft: number
  originTop: number
  gridWidth: number
  targetPreset: SizePresetKey
}

interface BentoGridContainerProps {
  layout: DashboardCardLayout[]
  onLayoutChange: (next: DashboardCardLayout[]) => void
  editMode: boolean
  renderCard: (
    item: DashboardCardLayout,
    meta: { compact: boolean; narrow: boolean; isDragging: boolean }
  ) => ReactNode
}

function snapPresetFromSize(
  width: number,
  height: number,
  gridWidth: number
): SizePresetKey {
  const isXl = typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  let col: 3 | 6 | 12 = 3

  if (isXl) {
    const quarterW = (gridWidth - GRID_GAP * 3) / 4
    const halfW = quarterW * 2 + GRID_GAP
    if (width >= halfW + quarterW * 0.75) {
      col = 12
    } else if (width >= quarterW * 1.48) {
      col = 6
    } else {
      col = 3
    }
  } else {
    const halfW = (gridWidth - GRID_GAP) / 2
    col = width >= halfW * 1.4 ? 6 : 3
  }

  let row: 1 | 2 | 3 = 2
  const row1Max = ROW_UNIT_HEIGHT + ROW_UNIT_HEIGHT * 0.56
  const row2Max = ROW_UNIT_HEIGHT * 2 + GRID_GAP + ROW_UNIT_HEIGHT * 0.56
  if (height < row1Max) {
    row = 1
  } else if (height <= row2Max) {
    row = 2
  } else {
    row = 3
  }

  return matchPresetBySpan(col, row)
}

export function BentoGridContainer({
  layout,
  onLayoutChange,
  editMode,
  renderCard,
}: BentoGridContainerProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const layoutRef = useRef(layout)
  layoutRef.current = layout

  const pendingDragRef = useRef<PendingDragState | null>(null)
  const lastSwapRef = useRef<{ targetId: CardId | null; time: number }>({
    targetId: null,
    time: 0,
  })

  const [dragState, setDragState] = useState<ActiveDragState | null>(null)
  const [resizeState, setResizeState] = useState<ResizeState | null>(null)
  const resizeRef = useRef<ResizeState | null>(null)
  resizeRef.current = resizeState

  const beginPointerDrag = useCallback(
    (cardId: CardId, e: React.PointerEvent<HTMLElement>, fromTopHandle = false) => {
      if (e.button !== 0 || resizeRef.current) return
      const target = e.target as HTMLElement | null
      if (
        !fromTopHandle &&
        target?.closest('button, a, input, textarea, select, [role="tooltip"]')
      ) {
        return
      }

      const cardEl = (e.currentTarget.closest('[data-bento-card-id]') ??
        e.currentTarget) as HTMLElement
      const rect = cardEl.getBoundingClientRect()
      const localY = e.clientY - rect.top

      // 非编辑态仅在卡片顶部区域（44px 内）触发拖拽，避免误触图表与内容区
      if (!editMode && !fromTopHandle && localY > 44) {
        return
      }

      pendingDragRef.current = {
        id: cardId,
        startX: e.clientX,
        startY: e.clientY,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
        width: rect.width,
        height: rect.height,
      }
    },
    [editMode]
  )

  const beginCornerResize = useCallback(
    (item: DashboardCardLayout, e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return
      e.stopPropagation()
      e.preventDefault()

      const cardEl = e.currentTarget.closest('[data-bento-card-id]') as HTMLElement | null
      if (!cardEl) return

      const rect = cardEl.getBoundingClientRect()
      const gridWidth = gridRef.current?.getBoundingClientRect().width || rect.width * 4

      document.body.style.userSelect = 'none'
      document.body.style.cursor = 'nwse-resize'

      setResizeState({
        id: item.id,
        startX: e.clientX,
        startY: e.clientY,
        startWidth: rect.width,
        startHeight: rect.height,
        currentWidth: rect.width,
        currentHeight: rect.height,
        originLeft: rect.left,
        originTop: rect.top,
        gridWidth,
        targetPreset: item.preset,
      })
    },
    []
  )

  // 拖拽排序全局指针监听
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const pending = pendingDragRef.current
      if (pending) {
        const dist = Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY)
        if (dist < 6) return
        pendingDragRef.current = null
        document.body.style.userSelect = 'none'
        document.body.style.cursor = 'grabbing'
        setDragState({
          id: pending.id,
          pointerX: e.clientX,
          pointerY: e.clientY,
          offsetX: pending.offsetX,
          offsetY: pending.offsetY,
          width: pending.width,
          height: pending.height,
        })
        return
      }

      if (resizeRef.current) {
        const r = resizeRef.current
        const dx = e.clientX - r.startX
        const dy = e.clientY - r.startY
        const nextWidth = Math.max(140, Math.min(r.gridWidth, r.startWidth + dx))
        const nextHeight = Math.max(110, Math.min(ROW_UNIT_HEIGHT * 3 + GRID_GAP * 2 + 48, r.startHeight + dy))
        const snapped = snapPresetFromSize(nextWidth, nextHeight, r.gridWidth)

        if (snapped !== r.targetPreset) {
          const updated = layoutRef.current.map((card) =>
            card.id === r.id ? { ...card, preset: snapped } : card
          )
          onLayoutChange(updated)
        }

        setResizeState((prev) =>
          prev
            ? {
                ...prev,
                currentWidth: nextWidth,
                currentHeight: nextHeight,
                targetPreset: snapped,
              }
            : null
        )
        return
      }

      setDragState((prev) => {
        if (!prev) return null
        return {
          ...prev,
          pointerX: e.clientX,
          pointerY: e.clientY,
        }
      })
    }

    const handlePointerUp = () => {
      pendingDragRef.current = null
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
      setDragState(null)
      setResizeState(null)
      lastSwapRef.current = { targetId: null, time: 0 }
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)
    return () => {
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [onLayoutChange])

  // 根据指针实时位置触发网格顺序交换
  useEffect(() => {
    if (!dragState || !gridRef.current) return

    const now = performance.now()
    if (now - lastSwapRef.current.time < 220) return

    const cards = Array.from(
      gridRef.current.querySelectorAll<HTMLElement>('[data-bento-card-id]')
    )

    let targetId: CardId | null = null
    for (const el of cards) {
      const id = el.dataset.bentoCardId as CardId | undefined
      if (!id || id === dragState.id) continue
      const rect = el.getBoundingClientRect()
      if (
        dragState.pointerX >= rect.left &&
        dragState.pointerX <= rect.right &&
        dragState.pointerY >= rect.top &&
        dragState.pointerY <= rect.bottom
      ) {
        targetId = id
        break
      }
    }

    if (!targetId) return

    const current = layoutRef.current
    const fromIdx = current.findIndex((c) => c.id === dragState.id)
    const toIdx = current.findIndex((c) => c.id === targetId)
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return

    lastSwapRef.current = { targetId, time: now }
    const next = [...current]
    const [moved] = next.splice(fromIdx, 1)
    next.splice(toIdx, 0, moved)
    onLayoutChange(next)
  }, [dragState, onLayoutChange])

  const draggedItem = dragState
    ? layout.find((item) => item.id === dragState.id) ?? null
    : null

  return (
    <LayoutGroup id="bento-dashboard-grid">
      <div
        ref={gridRef}
        className="grid grid-cols-1 md:grid-cols-6 xl:grid-cols-12 gap-5 grid-flow-dense md:auto-rows-[156px]"
      >
        {layout.map((item) => {
          const presetMeta = SIZE_PRESETS[item.preset]
          const isDragging = dragState?.id === item.id
          const isResizing = resizeState?.id === item.id
          const isCompact = presetMeta.row === 1
          const isNarrow = presetMeta.col === 3

          return (
            <motion.div
              key={item.id}
              layout
              transition={{
                layout: { type: 'spring', stiffness: 420, damping: 32, mass: 0.9 },
              }}
              data-bento-card-id={item.id}
              data-bento-preset={item.preset}
              onPointerDown={(e) => beginPointerDrag(item.id, e, false)}
              className={`group/bento relative min-w-0 ${presetMeta.spanClass} ${
                editMode ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              {/* 编辑态虚线外框提示 */}
              {(editMode || isResizing) && !isDragging && (
                <div
                  className={`pointer-events-none absolute -inset-[2px] rounded-[24px] border transition-opacity ${
                    isResizing
                      ? 'border-solid border-[#2568D4] bg-[#2568D4]/[0.03]'
                      : 'border-dashed border-[#2568D4]/40'
                  }`}
                  aria-hidden="true"
                />
              )}

              {/* 顶部隐形拖拽热区：鼠标放在顶部即可抓手拖拽 */}
              <div
                onPointerDown={(e) => {
                  e.stopPropagation()
                  beginPointerDrag(item.id, e, true)
                }}
                aria-label={`拖拽 ${CARD_TITLES[item.id]}`}
                title="按住顶部可拖拽排序"
                className="absolute top-0 left-4 right-4 h-4 z-20 cursor-grab active:cursor-grabbing flex items-center justify-center"
              >
                <span
                  className={`w-8 h-[3px] rounded-full transition-opacity duration-150 ${
                    item.id === 'darkCampus' ? 'bg-white/30' : 'bg-[#CBD5E1]'
                  } ${
                    editMode
                      ? 'opacity-90'
                      : 'opacity-0 group-hover/bento:opacity-80'
                  }`}
                />
              </div>

              {/* 卡片本体（拖拽时变为虚影占位） */}
              <div
                className={`h-full transition-all duration-150 ${
                  isDragging ? 'opacity-30 scale-[0.985]' : 'opacity-100'
                }`}
              >
                {renderCard(item, { compact: isCompact, narrow: isNarrow, isDragging })}
              </div>

              {/* 右下角隐形缩放热区：拖拉即可按预设吸附切换大小 */}
              <div
                onPointerDown={(e) => beginCornerResize(item, e)}
                aria-label={`调整 ${CARD_TITLES[item.id]} 大小`}
                title="拖拉右下角调整卡片大小"
                className="absolute bottom-0 right-0 w-5 h-5 z-20 cursor-nwse-resize rounded-br-[22px] flex items-end justify-end p-[5px] group/resize"
              >
                <svg
                  viewBox="0 0 12 12"
                  className={`w-2.5 h-2.5 transition-all duration-150 ${
                    isResizing
                      ? 'opacity-100 text-[#2568D4] scale-110'
                      : editMode
                      ? 'opacity-70 text-[#94A3B8] group-hover/resize:text-[#2568D4]'
                      : 'opacity-0 group-hover/bento:opacity-75 group-hover/resize:opacity-100 text-[#94A3B8] group-hover/resize:text-[#2568D4]'
                  }`}
                  fill="none"
                >
                  <path
                    d="M10.5 4.5V6.5C10.5 8.70914 8.70914 10.5 6.5 10.5H4.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </motion.div>
          )
        })}
      </div>

      {/* 跟随光标的悬浮拖拽预览层 */}
      {dragState &&
        draggedItem &&
        createPortal(
          <div
            className="fixed top-0 left-0 z-50 pointer-events-none rounded-[22px] bg-white/90 backdrop-blur-md border-2 border-[#2568D4] shadow-2xl p-5 flex flex-col justify-between"
            style={{
              width: dragState.width,
              height: dragState.height,
              transform: `translate3d(${dragState.pointerX - dragState.offsetX}px, ${
                dragState.pointerY - dragState.offsetY
              }px, 0) scale(1.02)`,
              transformOrigin: 'center center',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#111827] truncate">
                {CARD_TITLES[draggedItem.id]}
              </span>
              <span className="font-num text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#2568D4] text-white flex-shrink-0">
                {SIZE_PRESETS[draggedItem.preset].short} · {SIZE_PRESETS[draggedItem.preset].label}
              </span>
            </div>

            <div className="my-auto flex items-center justify-center">
              <div className="px-3.5 py-1.5 rounded-full bg-[#EEF4FD] border border-[#D4E4FA] text-xs font-medium text-[#2568D4]">
                松开鼠标即可放置到当前位置
              </div>
            </div>

            <div className="h-1.5 w-full rounded-full bg-[#EDF1F7] overflow-hidden">
              <div className="h-full w-1/2 rounded-full bg-[#2568D4]/70" />
            </div>
          </div>,
          document.body
        )}

      {/* 右下角拖拉缩放实时虚线与预设吸附指示框 */}
      {resizeState &&
        createPortal(
          <div
            className="fixed z-50 pointer-events-none rounded-[22px] border-2 border-dashed border-[#2568D4] bg-[#2568D4]/[0.04]"
            style={{
              left: resizeState.originLeft,
              top: resizeState.originTop,
              width: resizeState.currentWidth,
              height: resizeState.currentHeight,
            }}
          >
            <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#0F1E33] text-white text-[11px] font-medium shadow-lg flex items-center gap-1.5">
              <span className="font-num font-semibold text-[#60A5FA]">
                {SIZE_PRESETS[resizeState.targetPreset].short}
              </span>
              <span>{SIZE_PRESETS[resizeState.targetPreset].label}</span>
            </div>
          </div>,
          document.body
        )}
    </LayoutGroup>
  )
}
