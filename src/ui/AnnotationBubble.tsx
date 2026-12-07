import { useState } from 'react'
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

  const viewportWidth = typeof window === 'undefined' ? 320 : window.innerWidth
  const width = Math.min(320, viewportWidth - 16)
  const viewportHeight = typeof window === 'undefined' ? 0 : window.innerHeight
  const left = Math.min(Math.max(8, pending.rect.left), Math.max(8, viewportWidth - width - 8))
  const placeAbove = pending.rect.top > viewportHeight / 2
  const top = placeAbove ? pending.rect.top - 8 : pending.rect.bottom + 8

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
      className="bubble"
      style={{
        left,
        top,
        width,
        transform: placeAbove ? 'translateY(-100%)' : undefined,
      }}
      onMouseDown={(event) => event.stopPropagation()}
      role="dialog"
      aria-label="新建批注"
    >
      <div className="bubble__types">
        {TYPE_ORDER.map((value) => (
          <button
            key={value}
            type="button"
            className={`chip ${type === value ? 'chip--active' : ''}`}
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
