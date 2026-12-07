import { useEffect, useRef } from 'react'

interface Props {
  docName: string
  count: number
  busy: boolean
  canCopy: boolean
  remoteAvailable: boolean
  remoteEnabled: boolean
  onFile: (file: File) => void
  onPaste: () => void
  onDirectory: (files: FileList) => void
  onCopyReview: () => void
  onToggleRemote: () => void
}

export function Toolbar({
  docName,
  count,
  busy,
  canCopy,
  remoteAvailable,
  remoteEnabled,
  onFile,
  onPaste,
  onDirectory,
  onCopyReview,
  onToggleRemote,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const directoryRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    directoryRef.current?.setAttribute('webkitdirectory', '')
  }, [])

  return (
    <header className="toolbar">
      <strong className="toolbar__brand">ai-doc-reviewer</strong>
      <button type="button" onClick={() => inputRef.current?.click()}>
        打开文件
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".md,.markdown,.mdown,.txt"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onFile(file)
          event.target.value = ''
        }}
      />
      <button type="button" onClick={() => directoryRef.current?.click()}>
        打开目录
      </button>
      <input
        ref={directoryRef}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const files = event.target.files
          if (files && files.length > 0) onDirectory(files)
          event.target.value = ''
        }}
      />
      <button type="button" onClick={onPaste}>
        粘贴文本
      </button>
      {docName ? <span className="toolbar__doc">{docName}</span> : null}
      <span className="toolbar__spacer" />
      {busy ? <span className="toolbar__busy">加载中…</span> : null}
      {remoteAvailable ? (
        <label className="toolbar__toggle">
          <input
            type="checkbox"
            checked={remoteEnabled}
            onChange={onToggleRemote}
          />
          远程图表
        </label>
      ) : null}
      <span className="toolbar__count">{count} 条批注</span>
      <button type="button" className="primary" disabled={!canCopy} onClick={onCopyReview}>
        复制 REVIEW.md
      </button>
    </header>
  )
}
