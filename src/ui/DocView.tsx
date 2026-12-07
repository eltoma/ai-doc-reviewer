import { useCallback, useEffect, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import type { Annotation } from '../core/types'
import { postProcessDocument } from '../md/postProcess'
import { captureSelection, createBlockSelection, type SelectionPending } from './selection'

interface Props {
  source: string
  html: string
  annotations: Annotation[]
  sourcePath?: string | undefined
  remoteEnabled: boolean
  assetResolver?: ((src: string) => string | null) | undefined
  onSelection: (pending: SelectionPending) => void
  onBlockSelection: (pending: SelectionPending) => void
  onAnnotationClick: (id: string) => void
}

export function DocView({
  source,
  html,
  annotations,
  sourcePath,
  remoteEnabled,
  assetResolver,
  onSelection,
  onBlockSelection,
  onAnnotationClick,
}: Props) {
  const rootRef = useRef<HTMLElement>(null)
  const [processed, setProcessed] = useState(0)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const handle = () => {
      const selection = window.getSelection()
      if (!selection || selection.isCollapsed) return
      if (!root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return
      const captured = captureSelection(root, source, selection)
      if (captured) onSelection(captured)
    }

    const onMouseUp = (event: MouseEvent) => {
      if (event.button === 0) handle()
    }
    let timer: number | undefined
    const onSelectionChange = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(handle, 350)
    }

    root.addEventListener('mouseup', onMouseUp)
    document.addEventListener('selectionchange', onSelectionChange)
    return () => {
      root.removeEventListener('mouseup', onMouseUp)
      document.removeEventListener('selectionchange', onSelectionChange)
      window.clearTimeout(timer)
    }
  }, [source, onSelection])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let cancelled = false
    postProcessDocument(root, { sourcePath, remoteEnabled, assetResolver })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setProcessed((value) => value + 1)
      })
    return () => {
      cancelled = true
    }
  }, [html, sourcePath, remoteEnabled, assetResolver])

  const markAnnotations = useCallback(() => {
    const root = rootRef.current
    if (!root) return

    for (const element of Array.from(root.querySelectorAll<Element>('[data-line]'))) {
      const start = Number(element.getAttribute('data-line'))
      const end = Number(element.getAttribute('data-line-end') ?? start)
      const ids = annotations
        .filter((annotation) => annotation.lines[0] <= end && annotation.lines[1] >= start)
        .map((annotation) => annotation.id)
      element.classList.toggle('adr-marked', ids.length > 0)
      if (ids.length > 0) element.setAttribute('data-annotation-ids', ids.join(' '))
      else element.removeAttribute('data-annotation-ids')
    }
  }, [annotations])

  useEffect(() => {
    markAnnotations()
  }, [html, processed, markAnnotations])

  function blockPending(element: Element): SelectionPending | null {
    const start = Number(
      element.getAttribute('data-annotate-line') ??
        element.getAttribute('data-line'),
    )
    const end = Number(
      element.getAttribute('data-annotate-end') ??
        element.getAttribute('data-line-end') ??
        start,
    )
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null
    return createBlockSelection(source, start, end, element.getBoundingClientRect())
  }

  function handleClick(event: ReactMouseEvent<HTMLElement>) {
    const selection = window.getSelection()
    if (selection && !selection.isCollapsed) return

    const target = event.target
    if (!(target instanceof Element)) return

    const annotate = target.closest('[data-annotate-line]')
    if (annotate) {
      const pending = blockPending(annotate)
      if (pending) {
        event.preventDefault()
        onBlockSelection(pending)
        return
      }
    }

    const diagram = target.closest('.adr-diagram')
    if (diagram) {
      const carrier = target.closest('[data-line]')
      if (carrier && carrier !== diagram) {
        const pending = blockPending(carrier)
        if (pending) {
          event.preventDefault()
          onBlockSelection(pending)
          return
        }
      }
    }

    const carrier = target.closest('[data-annotation-ids]')
    if (!carrier) return
    const id = carrier.getAttribute('data-annotation-ids')?.split(' ')[0]
    if (id) onAnnotationClick(id)
  }

  return (
    <article
      ref={rootRef}
      className="doc"
      onClick={handleClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
