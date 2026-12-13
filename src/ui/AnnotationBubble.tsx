import { useLayoutEffect, useRef, useState } from 'react'
import type { AnnotationType } from '../core/types'
import { TYPE_LABELS, TYPE_ORDER } from './labels'
import type { SelectionPending } from './selection'

interface Props {
  pending: SelectionPending
  autoFocus: boolean
  onSubmit: (input: {
    type: AnnotationType
    comment: string
    replacement?: string
  }) => void
  onCancel: () => void
}

export function AnnotationBubble({
  pending,
  autoFocus,
  onSubmit,
  onCancel,
}: Props) {
  const [type, setType] = useState<AnnotationType>('fix')
  const [comment, setComment] = useState('')
  const [replacement, setReplacement] = useState('')
  const bubbleRef = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === 'undefined' ? 320 : window.innerWidth,
    height: typeof window === 'undefined' ? 0 : window.innerHeight,
  }))

  useLayoutEffect(() => {
    const measure = () => {
      setHeight(bubbleRef.current?.offsetHeight ?? 0)
      setViewport({
        width: window.visualViewport?.width ?? window.innerWidth,
        height: window.visualViewport?.height ?? window.innerHeight,
      })
    }
    measure()
    window.addEventListener('resize', measure)
    window.visualViewport?.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('resize', measure)
      window.visualViewport?.removeEventListener('resize', measure)
    }
  }, [type])

  const width = Math.min(320, viewport.width - 16)
  const viewportWidth = viewport.width
  const viewportHeight = viewport.height
  const left = Math.min(Math.max(8, pending.rect.left), Math.max(8, viewportWidth - width - 8))
  const margin = 8
  const below = pending.rect.bottom + margin
  const above = pending.rect.top - margin - height
  const preferAbove = pending.rect.top > viewportHeight / 2
  let top = preferAbove ? above : below
  if (height > 0) {
    if (top < margin) top = below
    if (top + height > viewportHeight - margin) top = above
    top = Math.max(
      margin,
      Math.min(top, Math.max(margin, viewportHeight - height - margin)),
    )
  }

  const commentRequired = type !== 'highlight'
  const canSubmit = !commentRequired || comment.trim().length > 0

  async function copySelection() {
    try {
      await navigator.clipboard.writeText(pending.selectedText)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = pending.selectedText
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      textarea.remove()
    }
  }

  function submit() {
    if (!canSubmit) return
    onSubmit({
      type,
      comment: comment.trim(),
      ...(type === 'suggestion' && replacement.trim()
        ? { replacement: replacement.trim() }
        : {}),
    })
  }

  return (
    <div
      ref={bubbleRef}
      className="bubble"
      style={{ left, top, width }}
      onMouseDown={(event) => event.stopPropagation()}
      role="dialog"
      aria-label="新建批注"
    >
      <div className="bubble__types">
        {TYPE_ORDER.map((value) => (
          <button
            key={value}
            type="button"
            className={`chip chip--${value} ${type === value ? 'chip--active' : ''}`}
            onClick={() => setType(value)}
          >
            {TYPE_LABELS[value]}
          </button>
        ))}
      </div>
      <textarea
        className="bubble__comment"
        autoFocus={autoFocus}
        value={comment}
        placeholder={commentRequired ? '写批注…' : '标记说明（可选）'}
        onChange={(event) => setComment(event.target.value)}
        rows={3}
      />
      {type === 'suggestion' ? (
        <textarea
          className="bubble__replacement"
          value={replacement}
          placeholder="建议替换文本（可选）"
          onChange={(event) => setReplacement(event.target.value)}
          rows={2}
        />
      ) : null}
      <div className="bubble__actions">
        <button type="button" onClick={copySelection}>
          复制选中文字
        </button>
        <span className="bubble__spacer" />
        <button type="button" onClick={onCancel}>
          取消
        </button>
        <button type="button" className="primary" disabled={!canSubmit} onClick={submit}>
          提交
        </button>
      </div>
    </div>
  )
}
