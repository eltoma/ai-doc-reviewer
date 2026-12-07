// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { captureSelection } from '../../src/ui/selection'

function setup(): Element {
  document.body.innerHTML = `
    <article class="doc">
      <p data-line="1" data-line-end="1">one</p>
      <p data-line="3" data-line-end="3">two</p>
    </article>
    <p id="outside">outside</p>
  `
  return document.querySelector('.doc')!
}

describe('captureSelection', () => {
  beforeEach(() => {
    window.getSelection()?.removeAllRanges()
  })

  it('captures a multi-block selection as a closed line range', () => {
    const root = setup()
    const first = root.querySelectorAll('p')[0]!.firstChild!
    const second = root.querySelectorAll('p')[1]!.firstChild!
    const range = document.createRange()
    range.setStart(first, 0)
    range.setEnd(second, 3)
    const selection = window.getSelection()!
    selection.addRange(range)

    const pending = captureSelection(root, 'one\n\ntwo', selection)
    expect(pending?.anchor.lines).toEqual([1, 3])
    expect(pending?.anchor.quote).toBe('one\n\ntwo')
  })

  it('returns null for a collapsed selection', () => {
    const root = setup()
    const selection = window.getSelection()!
    selection.collapse(root.querySelector('p')!.firstChild!, 1)
    expect(captureSelection(root, 'one\n\ntwo', selection)).toBeNull()
  })

  it('returns null when the selection is outside the document root', () => {
    const root = setup()
    const outside = document.getElementById('outside')!.firstChild!
    const range = document.createRange()
    range.setStart(outside, 0)
    range.setEnd(outside, 3)
    const selection = window.getSelection()!
    selection.addRange(range)
    expect(captureSelection(root, 'one\n\ntwo', selection)).toBeNull()
  })
})
