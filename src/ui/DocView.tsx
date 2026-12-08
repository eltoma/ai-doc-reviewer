import { useEffect, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import type { Annotation } from '../core/types'
import { postProcessDocument } from '../md/postProcess'
import { markAnnotations } from './marking'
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
      // A debounced selection must not recreate the bubble after a drawer or
      // dialog opened.
      if (document.querySelector('.mobile-drawer, .modal')) return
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
    const controller = new AbortController()
    // React may re-render without resetting dangerouslySetInnerHTML, so start
    // from the raw HTML every run; post-processing is a DOM transform.
    root.innerHTML = html
    postProcessDocument(root, {
      sourcePath,
      remoteEnabled,
      assetResolver,
      signal: controller.signal,
    })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setProcessed((value) => value + 1)
      })
    return () => {
      controller.abort()
    }
  }, [html, sourcePath, remoteEnabled, assetResolver])

  useEffect(() => {
    const root = rootRef.current
    if (root) markAnnotations(root, annotations)
  }, [html, processed, annotations])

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

    const marked = target.closest('[data-annotation-ids]')
    const id = marked?.getAttribute('data-annotation-ids')?.split(' ')[0]
    if (id) {
      onAnnotationClick(id)
      return
    }

    const diagram = target.closest('.adr-diagram')
    if (diagram) {
      if (diagram.getAttribute('data-granularity') === 'block') {
        const pending = blockPending(diagram)
        if (pending) {
          event.preventDefault()
          onBlockSelection(pending)
          return
        }
      }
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
