import { useEffect, useRef, useState } from 'react'

export interface Reveal {
  path: string
  token: number
}

/** True when `path` equals `ancestor` or lives below it. */
export function isAncestorOrSelf(ancestor: string, path: string): boolean {
  if (ancestor === path) return true
  return path.startsWith(`${ancestor}/`) || path.startsWith(`${ancestor}\\`)
}

/** True when `path` lives strictly below `ancestor` (an empty ancestor is the tree root). */
export function isStrictDescendant(path: string, ancestor: string): boolean {
  if (path === ancestor) return false
  if (!ancestor) return path !== ''
  return path.startsWith(`${ancestor}/`) || path.startsWith(`${ancestor}\\`)
}

/** Parent directory of a file path ('' when the file sits at the top). */
export function parentPath(filePath: string): string {
  const index = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'))
  return index > 0 ? filePath.slice(0, index) : ''
}

/**
 * Keeps a directory node's expansion in sync with the selected file:
 * ancestors of the target open, deeper branches close, the target scrolls into view.
 */
export function useDirectoryReveal(
  nodePath: string,
  reveal: Reveal | null,
  initialOpen = false,
) {
  const [open, setOpen] = useState(initialOpen)
  const ref = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!reveal) return
    if (isAncestorOrSelf(nodePath, reveal.path)) setOpen(true)
    else if (isStrictDescendant(nodePath, reveal.path)) setOpen(false)
  }, [nodePath, reveal])

  useEffect(() => {
    if (reveal?.path !== nodePath) return
    ref.current?.scrollIntoView({ block: 'nearest' })
  }, [nodePath, reveal])

  return { open, setOpen, ref }
}
