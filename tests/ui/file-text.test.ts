import { describe, expect, it } from 'vitest'
import { readLocalTextFile } from '../../src/ui/fileText'

describe('readLocalTextFile', () => {
  it('reads valid UTF-8 markdown', async () => {
    const file = new File(['# 标题\n'], 'doc.md')
    await expect(readLocalTextFile(file)).resolves.toBe('# 标题\n')
  })

  it('rejects non-text extensions', async () => {
    const file = new File(['#!/bin/sh\n'], 'script.sh')
    await expect(readLocalTextFile(file)).rejects.toThrow('仅支持 Markdown / 文本文件')
  })

  it('rejects invalid UTF-8', async () => {
    const file = new File([new Uint8Array([0xff, 0xfe, 0x00])], 'bad.md')
    await expect(readLocalTextFile(file)).rejects.toThrow('文件不是合法 UTF-8')
  })
})
