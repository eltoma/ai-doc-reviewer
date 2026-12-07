import { createAnchor } from '../core/lines'
import type { Anchor } from '../core/types'

export interface SelectionPending {
  anchor: Anchor
  selectedText: string
  rect: DOMRect
}

function normalizeEndpoint(container: Node, offset: number): Node {
  if (container.nodeType === Node.ELEMENT_NODE) {
    const element = container as Element
    return element.childNodes[offset] ?? element.childNodes[offset - 1] ?? container
  }
  return container
}

function closestCarrier(node: Node, root: Element): Element | null {
  let current: Element | null =
    node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
  while (current && current !== root) {
    if (current.getAttribute('data-line')) return current
    current = current.parentElement
  }
  return null
}

function selectionRect(range: Range): DOMRect {
  if (typeof range.getBoundingClientRect === 'function') {
    return range.getBoundingClientRect()
  }
  return {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    toJSON: () => ({}),
  } as DOMRect
}

export function createBlockSelection(
  source: string,
  start: number,
  end: number,
  rect: DOMRect,
): SelectionPending | null {
  const anchor = createAnchor(source, start, end)
  if (!anchor) return null
  return { anchor, selectedText: '', rect }
}

export function captureSelection(
  root: Element,
  source: string,
  selection: Selection,
): SelectionPending | null {
  if (selection.isCollapsed || selection.rangeCount === 0) return null
  const range = selection.getRangeAt(0)
  if (!root.contains(range.commonAncestorContainer)) return null

  const startCarrier = closestCarrier(
    normalizeEndpoint(range.startContainer, range.startOffset),
    root,
  )
  const endCarrier = closestCarrier(
    normalizeEndpoint(range.endContainer, range.endOffset),
    root,
  )
  if (!startCarrier || !endCarrier) return null

  const start = Number(startCarrier.getAttribute('data-line'))
  const end = Number(
    endCarrier.getAttribute('data-line-end') ?? endCarrier.getAttribute('data-line'),
  )
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < start) {
    return null
  }

  const anchor = createAnchor(source, start, end)
  if (!anchor) return null

  return {
    anchor,
    selectedText: selection.toString(),
    rect: selectionRect(range),
  }
}
