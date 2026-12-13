import { useRef } from 'react'
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from 'react'
import {
  ANNOTATION_WIDTH_DEFAULT,
  ANNOTATION_WIDTH_MAX,
  ANNOTATION_WIDTH_MIN,
  clampAnnotationWidth,
} from './settings'

interface Props {
  width: number
  onPreview: (width: number) => void
  onCommit: (width: number, startWidth: number) => void
  children: ReactNode
}

interface DragState {
  startX: number
  startWidth: number
  nextWidth: number
}

export function AnnotationRail({ width, onPreview, onCommit, children }: Props) {
  const dragRef = useRef<DragState | null>(null)

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      startX: event.clientX,
      startWidth: width,
      nextWidth: width,
    }
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const next = clampAnnotationWidth(
      drag.startWidth + (drag.startX - event.clientX),
    )
    drag.nextWidth = next
    onPreview(next)
  }

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    onCommit(drag.nextWidth, drag.startWidth)
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    let next = width
    if (event.key === 'ArrowLeft') next = width + 16
    else if (event.key === 'ArrowRight') next = width - 16
    else if (event.key === 'Home') next = ANNOTATION_WIDTH_MIN
    else if (event.key === 'End') next = ANNOTATION_WIDTH_MAX
    else return
    event.preventDefault()
    onCommit(clampAnnotationWidth(next), width)
  }

  return (
    <div className="rail-wrap">
      <div
        className="rail__grip"
        role="separator"
        aria-label="调整批注栏宽度"
        aria-orientation="vertical"
        aria-valuemin={ANNOTATION_WIDTH_MIN}
        aria-valuemax={ANNOTATION_WIDTH_MAX}
        aria-valuenow={width}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={onKeyDown}
        onDoubleClick={() =>
          onCommit(ANNOTATION_WIDTH_DEFAULT, width)
        }
      />
      <div className="rail">{children}</div>
    </div>
  )
}
