import { describe, expect, it } from 'vitest'
import { locate } from '../../src/core/locator'

describe('reference locator', () => {
  it('uses recorded lines when the quote still matches', () => {
    const source = 'one\ntwo\nthree'
    expect(
      locate(source, { lines: [2, 2], quote: 'two', prefix: 'one\n', suffix: '\nthree' }),
    ).toEqual({ status: 'exact', lines: [2, 2] })
  })

  it('finds a shifted quote with context after an unrelated edit', () => {
    const source = 'zero\none\ntwo\nthree'
    expect(
      locate(source, { lines: [2, 2], quote: 'two', prefix: 'one\n', suffix: '\nthree' }),
    ).toEqual({ status: 'located', lines: [3, 3], offset: 9 })
  })

  it('reports orphan when the target text changed', () => {
    const source = 'one\nTWO\nthree'
    expect(
      locate(source, { lines: [2, 2], quote: 'two', prefix: 'one\n', suffix: '\nthree' }),
    ).toEqual({ status: 'orphan', reason: 'not-found' })
  })

  it('disambiguates duplicate quotes with prefix/suffix', () => {
    const source = 'alpha\nfoo\nomega\nbeta\nfoo\ngamma'
    expect(
      locate(source, { lines: [1, 1], quote: 'foo', prefix: 'alpha\n', suffix: '\nomega' }),
    ).toEqual({ status: 'located', lines: [2, 2], offset: 6 })
  })

  it('reports ambiguous when quote and context repeat', () => {
    const source = 'x\nfoo\ny\nx\nfoo\ny'
    expect(
      locate(source, { lines: [1, 1], quote: 'foo', prefix: 'x\n', suffix: '\ny' }),
    ).toEqual({ status: 'orphan', reason: 'ambiguous' })
  })

  it('reports orphan when the target was deleted', () => {
    const source = 'one\nthree'
    expect(locate(source, { lines: [2, 2], quote: 'two', prefix: 'one\n', suffix: '\nthree' }))
      .toEqual({ status: 'orphan', reason: 'not-found' })
  })

  it('reports invalid-lines for a bad range', () => {
    expect(
      locate('one\ntwo', { lines: [0, 1], quote: 'one', prefix: '', suffix: '' }),
    ).toEqual({ status: 'orphan', reason: 'invalid-lines' })
    expect(
      locate('one\ntwo', { lines: [1.5, 2], quote: 'one', prefix: '', suffix: '' }),
    ).toEqual({ status: 'orphan', reason: 'invalid-lines' })
  })

  it('computes the end line of a multi-line quote', () => {
    const source = 'one\ntwo\nthree\nfour'
    const result = locate(source, {
      lines: [1, 1],
      quote: 'two\nthree',
      prefix: 'one\n',
      suffix: '\nfour',
    })
    expect(result).toEqual({ status: 'located', lines: [2, 3], offset: 4 })
  })
})
