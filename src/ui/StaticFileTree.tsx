import { useMemo, useState } from 'react'
import { buildStaticTree, type StaticTreeNode } from './staticDirectory'

interface Props {
  label: string
  paths: string[]
  activePath: string
  onOpenFile: (path: string) => void
}

export function StaticFileTree({ label, paths, activePath, onOpenFile }: Props) {
  const tree = useMemo(() => buildStaticTree(paths), [paths])

  return (
    <nav className="filetree" aria-label="文件树">
      <div className="filetree__root" title={label}>
        {label}
      </div>
      {tree.length === 0 ? (
        <p className="filetree__hint">没有 Markdown 文件</p>
      ) : (
        <ul className="tree">
          {tree.map((node) => (
            <StaticNode
              key={node.path}
              node={node}
              depth={0}
              activePath={activePath}
              onOpenFile={onOpenFile}
            />
          ))}
        </ul>
      )}
    </nav>
  )
}

interface NodeProps {
  node: StaticTreeNode
  depth: number
  activePath: string
  onOpenFile: (path: string) => void
}

function StaticNode({ node, depth, activePath, onOpenFile }: NodeProps) {
  const [open, setOpen] = useState(true)

  if (node.kind === 'file') {
    return (
      <li>
        <button
          type="button"
          className={`tree__file ${activePath === node.path ? 'is-active' : ''}`}
          style={{ paddingLeft: 8 + depth * 12 }}
          onClick={() => onOpenFile(node.path)}
        >
          {node.name}
        </button>
      </li>
    )
  }

  return (
    <li>
      <button
        type="button"
        className="tree__dir"
        style={{ paddingLeft: 8 + depth * 12 }}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="tree__caret" aria-hidden="true" /> {node.name}
      </button>
      {open ? (
        <ul className="tree">
          {node.children.map((child) => (
            <StaticNode
              key={child.path}
              node={child}
              depth={depth + 1}
              activePath={activePath}
              onOpenFile={onOpenFile}
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}
