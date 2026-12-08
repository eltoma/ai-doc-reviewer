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

type IconName = 'file' | 'folder' | 'paste' | 'copy'

const ICON_PATHS: Record<IconName, string[]> = {
  file: ['M5 3.25h6.25L15 7v9.75H5z', 'M11.25 3.25V7H15'],
  folder: ['M2.75 5.5h5l1.5 2h8v9h-14.5z'],
  paste: ['M7.25 3.5h5.5v2.25h-5.5z', 'M5.5 4.75h-1v12h11v-12h-1', 'M8 10h4M8 13h4'],
  copy: ['M7 6.25h8.25V16.5H7z', 'M4.75 3.5h8.25v2.75', 'M4.75 3.5v10.25h2.25'],
}

function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  )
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
      <div className="toolbar__identity">
        <span className="toolbar__mark" aria-hidden="true" />
        <strong className="toolbar__brand">ai-doc-reviewer</strong>
        {docName ? (
          <span className="toolbar__doc" title={docName}>
            {docName}
          </span>
        ) : null}
      </div>

      <div className="toolbar__actions">
        <button type="button" onClick={() => inputRef.current?.click()}>
          <Icon name="file" />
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
          <Icon name="folder" />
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
          <Icon name="paste" />
          粘贴文本
        </button>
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
      </div>

      <div className="toolbar__end">
        {busy ? <span className="toolbar__busy">加载中…</span> : null}
        <span className="toolbar__count">{count} 条批注</span>
        <button
          type="button"
          className="primary toolbar__copy"
          disabled={!canCopy}
          onClick={onCopyReview}
        >
          <Icon name="copy" />
          复制 REVIEW.md
        </button>
      </div>
    </header>
  )
}
