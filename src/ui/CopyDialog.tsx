import { useEffect, useRef } from 'react'

interface Props {
  text: string
  onClose: () => void
}

export function CopyDialog({ text, onClose }: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    textareaRef.current?.focus()
    textareaRef.current?.select()
  }, [])

  return (
    <div
      className="modal"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="modal__panel copy-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="手动复制 REVIEW.md"
      >
        <h2>手动复制 REVIEW.md</h2>
        <p className="copy-dialog__hint">
          浏览器未授予剪贴板权限。内容已全选，按 Cmd/Ctrl+C 复制。
        </p>
        <textarea
          ref={textareaRef}
          className="modal__input"
          readOnly
          value={text}
          aria-label="REVIEW.md 内容"
        />
        <div className="modal__actions">
          <button type="button" onClick={onClose}>
            关闭
          </button>
        </div>
      </div>
    </div>
  )
}
