import { useState } from 'react'

interface Props {
  onClose: () => void
  onSubmit: (text: string) => void
}

export function PasteDialog({ onClose, onSubmit }: Props) {
  const [text, setText] = useState('')

  return (
    <div
      className="modal"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal__panel" role="dialog" aria-modal="true" aria-label="粘贴文本">
        <h2>粘贴 Markdown</h2>
        <textarea
          className="modal__input"
          autoFocus
          value={text}
          placeholder="在这里粘贴 Markdown 文本…"
          onChange={(event) => setText(event.target.value)}
          rows={12}
        />
        <div className="modal__actions">
          <button type="button" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="primary"
            disabled={text.trim().length === 0}
            onClick={() => onSubmit(text)}
          >
            打开
          </button>
        </div>
      </div>
    </div>
  )
}
