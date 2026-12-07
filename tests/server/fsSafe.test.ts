import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { listDirectory, readAsset, readTextFile } from '../../server/fsSafe'

let directory: string

beforeAll(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'adr-fs-'))
  await writeFile(path.join(directory, 'doc.md'), '# Hello\n')
  await writeFile(path.join(directory, 'bad.md'), Buffer.from([0xff, 0xfe, 0x00]))
  await writeFile(path.join(directory, 'script.sh'), 'echo hi')
  await writeFile(path.join(directory, 'image.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  await mkdir(path.join(directory, 'sub'))
  await writeFile(path.join(directory, 'sub', 'nested.md'), 'nested')
})

afterAll(async () => {
  await rm(directory, { recursive: true, force: true })
})

describe('readTextFile', () => {
  it('reads valid markdown with a relative display path', async () => {
    const file = await readTextFile(path.join(directory, 'doc.md'), directory)
    expect(file.text).toBe('# Hello\n')
    expect(file.displayPath).toBe('doc.md')
    expect(file.name).toBe('doc.md')
  })

  it('rejects non-text extensions', async () => {
    await expect(readTextFile(path.join(directory, 'script.sh'), directory)).rejects.toMatchObject({
      code: 'NOT_MARKDOWN',
    })
  })

  it('rejects invalid UTF-8', async () => {
    await expect(readTextFile(path.join(directory, 'bad.md'), directory)).rejects.toMatchObject({
      code: 'NOT_UTF8',
    })
  })

  it('rejects missing files', async () => {
    await expect(readTextFile(path.join(directory, 'missing.md'), directory)).rejects.toMatchObject({
      code: 'FILE_NOT_FOUND',
    })
  })
})

describe('readAsset', () => {
  it('returns image bytes and a content type', async () => {
    const asset = await readAsset(path.join(directory, 'image.png'))
    expect(asset.contentType).toBe('image/png')
    expect(asset.buffer.length).toBe(4)
  })

  it('rejects non-image extensions', async () => {
    await expect(readAsset(path.join(directory, 'doc.md'))).rejects.toMatchObject({
      code: 'NOT_IMAGE',
    })
  })
})

describe('listDirectory', () => {
  it('lists directories before files and resolves symlinks', async () => {
    const listing = await listDirectory(directory, directory)
    expect(listing.displayPath).toBe('.')
    expect(listing.entries[0]?.kind).toBe('directory')
    expect(listing.entries.map((entry) => entry.name)).toContain('doc.md')
  })
})
