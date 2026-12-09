import { useEffect, useState } from 'react'
import { fetchDirectory, type DirEntry } from './bridge'

const TEXT_FILE = /\.(md|markdown|mdown|txt)$/i

function visibleEntries(entries: DirEntry[]): DirEntry[] {
  return entries.filter(
    (entry) => entry.kind === 'directory' || TEXT_FILE.test(entry.name),
  )
}

interface FileTreeProps {
  root: string
  label: string
  activePath: string
  onOpenFile: (path: string) => void
}

export function FileTree({ root, label, activePath, onOpenFile }: FileTreeProps) {
  return (
    <nav className="filetree" aria-label="文件树">
      <div className="filetree__root" title={label}>
        {label}
      </div>
      <DirectoryBranch
        path={root}
        depth={0}
        activePath={activePath}
        onOpenFile={onOpenFile}
      />
    </nav>
  )
}

interface BranchProps {
  path: string
  depth: number
  activePath: string
  onOpenFile: (path: string) => void
}

function DirectoryBranch({ path, depth, activePath, onOpenFile }: BranchProps) {
  const [entries, setEntries] = useState<DirEntry[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    fetchDirectory(path)
      .then((listing) => {
        if (!cancelled) setEntries(visibleEntries(listing.entries))
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      })
    return () => {
      cancelled = true
    }
  }, [path])

  if (error) return <p className="filetree__hint">{error}</p>
  if (!entries) return <p className="filetree__hint">加载中…</p>
  if (entries.length === 0) return <p className="filetree__hint">没有 Markdown 文件</p>

  return (
    <ul className="tree">
      {entries.map((entry) =>
        entry.kind === 'directory' ? (
          <DirectoryNode
            key={entry.path}
            entry={entry}
            depth={depth}
            activePath={activePath}
            onOpenFile={onOpenFile}
          />
        ) : (
          <li key={entry.path}>
            <button
              type="button"
              className={`tree__file ${activePath === entry.path ? 'is-active' : ''}`}
              style={{ paddingLeft: 8 + depth * 12 }}
              onClick={() => onOpenFile(entry.path)}
            >
              {entry.name}
            </button>
          </li>
        ),
      )}
    </ul>
  )
}

interface NodeProps {
  entry: DirEntry
  depth: number
  activePath: string
  onOpenFile: (path: string) => void
}

function DirectoryNode({ entry, depth, activePath, onOpenFile }: NodeProps) {
  const [open, setOpen] = useState(false)

  return (
    <li>
      <button
        type="button"
        className="tree__dir"
        style={{ paddingLeft: 8 + depth * 12 }}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="tree__caret" aria-hidden="true" /> {entry.name}
      </button>
      {open ? (
        <DirectoryBranch
          path={entry.path}
          depth={depth + 1}
          activePath={activePath}
          onOpenFile={onOpenFile}
        />
      ) : null}
    </li>
  )
}
