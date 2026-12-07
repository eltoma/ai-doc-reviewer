// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import type { Annotation } from '../../src/core/types'
import { findAnnotationCarrier, markAnnotations } from '../../src/ui/marking'

function annotation(id: string, lines: [number, number]): Annotation {
  return {
    id,
    type: 'fix',
    lines,
    quote: '',
    prefix: '',
    suffix: '',
    selectedText: '',
    comment: 'x',
  }
}

function setup(): HTMLElement {
  document.body.innerHTML = `
    <article class="doc">
      <div class="section" data-line="1" data-line-end="5">
        <p class="first" data-line="2" data-line-end="2">one</p>
        <p class="second" data-line="3" data-line-end="3">two</p>
      </div>
      <div class="diagram" data-line="6" data-line-end="9">
        <svg><g data-line="7" data-line-end="7"><text>node</text></g></svg>
      </div>
    </article>
  `
  return document.querySelector('.doc')!
}

describe('markAnnotations', () => {
  beforeEach(() => {
    setup()
  })

  it('marks the innermost exact carrier instead of its ancestors', () => {
    const root = setup()
    markAnnotations(root, [annotation('a', [2, 2])])
    expect(root.querySelector('.first')?.classList.contains('adr-marked')).toBe(true)
    expect(root.querySelector('.section')?.classList.contains('adr-marked')).toBe(false)
    expect(findAnnotationCarrier(root, 'a')).toBe(root.querySelector('.first'))
  })

  it('marks a block carrier whose range matches exactly', () => {
    const root = setup()
    markAnnotations(root, [annotation('b', [6, 9])])
    expect(root.querySelector('.diagram')?.classList.contains('adr-marked')).toBe(true)
    expect(root.querySelector('[data-line="7"]')?.classList.contains('adr-marked')).toBe(false)
  })

  it('marks line-level diagram elements', () => {
    const root = setup()
    markAnnotations(root, [annotation('c', [7, 7])])
    const node = root.querySelector('[data-line="7"]')!
    expect(node.classList.contains('adr-marked')).toBe(true)
    expect(root.querySelector('.diagram')?.classList.contains('adr-marked')).toBe(false)
  })

  it('marks multiple deepest carriers when no single carrier covers the range', () => {
    const root = setup()
    markAnnotations(root, [annotation('d', [2, 3])])
    expect(root.querySelector('.first')?.classList.contains('adr-marked')).toBe(true)
    expect(root.querySelector('.second')?.classList.contains('adr-marked')).toBe(true)
    expect(root.querySelector('.section')?.classList.contains('adr-marked')).toBe(false)
  })

  it('clears previous marks when annotations change', () => {
    const root = setup()
    markAnnotations(root, [annotation('a', [2, 2])])
    markAnnotations(root, [])
    expect(root.querySelectorAll('.adr-marked')).toHaveLength(0)
    expect(root.querySelectorAll('[data-annotation-ids]')).toHaveLength(0)
  })
})
