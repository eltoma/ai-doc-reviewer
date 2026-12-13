import { useMemo } from 'react'
import { buildStaticTree, type StaticTreeNode } from './staticDirectory'
import { useDirectoryReveal, type Reveal } from './treeReveal'

interface Props {
  label: string
  paths: string[]
  activePath: string
  activeDirectory: string
  reveal: Reveal | null
  onOpenFile: (path: string) => void
}

export function StaticFileTree({
  label,
  paths,
  activePath,
  activeDirectory,
  reveal,
  onOpenFile,
}: Props) {
  const tree = useMemo(() => buildStaticTree(paths), [paths])

  return (
    <nav className="filetree" aria-label="文件树">
      <div className="filetree__root" title={label}>
        {label}
      </div>
      {activeDirectory ? (
        <div className="filetree__path" title={activeDirectory}>
          {activeDirectory.split(/[\\/]+/).join(' / ')}
        </div>
      ) : null}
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
              reveal={reveal}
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
  reveal: Reveal | null
  onOpenFile: (path: string) => void
}

function StaticNode({ node, depth, activePath, reveal, onOpenFile }: NodeProps) {
  const { open, setOpen, ref } = useDirectoryReveal(node.path, reveal, true)
  const revealed = open && reveal?.path === node.path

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
        ref={ref}
        type="button"
        className={`tree__dir${revealed ? ' is-revealed' : ''}`}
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
              reveal={reveal}
              onOpenFile={onOpenFile}
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}
