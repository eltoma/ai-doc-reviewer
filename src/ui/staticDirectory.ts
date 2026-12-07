import { TEXT_FILE } from './fileText'

export interface StaticTreeNode {
  name: string
  path: string
  kind: 'file' | 'directory'
  children: StaticTreeNode[]
}

export interface CollectedStaticFiles {
  rootLabel: string
  files: Map<string, File>
  markdownPaths: string[]
}

export function collectStaticFiles(list: FileList | File[]): CollectedStaticFiles {
  const files = new Map<string, File>()
  let rootLabel = ''

  for (const file of Array.from(list)) {
    const relative =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
    const parts = relative.split('/').filter(Boolean)
    if (parts.length === 0) continue
    if (!rootLabel && parts.length > 1) rootLabel = parts[0]!
    const path = parts.length > 1 ? parts.slice(1).join('/') : parts[0]!
    if (path) files.set(path, file)
  }

  return {
    rootLabel: rootLabel || '选择的目录',
    files,
    markdownPaths: [...files.keys()].filter((path) => TEXT_FILE.test(path)).sort(),
  }
}

function sortNodes(nodes: StaticTreeNode[]): StaticTreeNode[] {
  nodes.sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === 'directory' ? -1 : 1
    return left.name.localeCompare(right.name)
  })
  for (const node of nodes) {
    if (node.kind === 'directory') sortNodes(node.children)
  }
  return nodes
}

export function buildStaticTree(paths: string[]): StaticTreeNode[] {
  const root: StaticTreeNode[] = []

  for (const path of paths) {
    const parts = path.split('/')
    let level = root
    let prefix = ''
    for (let index = 0; index < parts.length; index += 1) {
      const name = parts[index]!
      prefix = prefix ? `${prefix}/${name}` : name
      const isFile = index === parts.length - 1
      let node = level.find(
        (candidate) =>
          candidate.name === name &&
          candidate.kind === (isFile ? 'file' : 'directory'),
      )
      if (!node) {
        node = {
          name,
          path: prefix,
          kind: isFile ? 'file' : 'directory',
          children: [],
        }
        level.push(node)
      }
      if (!isFile) level = node.children
    }
  }

  return sortNodes(root)
}

export function resolveRelativeStatic(basePath: string, src: string): string | null {
  const clean = src.split(/[?#]/)[0] ?? ''
  if (!clean || clean.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(clean)) {
    return null
  }

  let decoded: string
  try {
    decoded = decodeURIComponent(clean)
  } catch {
    decoded = clean
  }

  const parts = basePath.split('/')
  parts.pop()
  for (const part of decoded.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (parts.length === 0) return null
      parts.pop()
    } else {
      parts.push(part)
    }
  }
  return parts.join('/')
}
