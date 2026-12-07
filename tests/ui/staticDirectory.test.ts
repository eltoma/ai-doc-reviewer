import { describe, expect, it } from 'vitest'
import {
  buildStaticTree,
  collectStaticFiles,
  resolveRelativeStatic,
} from '../../src/ui/staticDirectory'

function fakeFile(path: string): File {
  return { name: path.split('/').pop() ?? path, webkitRelativePath: path } as File
}

describe('collectStaticFiles', () => {
  it('strips the selected root folder and keeps markdown files', () => {
    const collected = collectStaticFiles([
      fakeFile('root/one.md'),
      fakeFile('root/sub/two.md'),
      fakeFile('root/pixel.svg'),
    ])
    expect(collected.rootLabel).toBe('root')
    expect(collected.markdownPaths).toEqual(['one.md', 'sub/two.md'])
    expect(collected.files.has('pixel.svg')).toBe(true)
  })
})

describe('buildStaticTree', () => {
  it('groups paths into directories before files', () => {
    const tree = buildStaticTree(['one.md', 'sub/two.md'])
    expect(tree[0]?.kind).toBe('directory')
    expect(tree[0]?.children[0]?.name).toBe('two.md')
    expect(tree[1]?.name).toBe('one.md')
  })
})

describe('resolveRelativeStatic', () => {
  it('resolves relative assets against the document path', () => {
    expect(resolveRelativeStatic('sub/one.md', '../pixel.svg')).toBe('pixel.svg')
    expect(resolveRelativeStatic('one.md', 'pixel.svg')).toBe('pixel.svg')
  })

  it('rejects absolute and remote sources', () => {
    expect(resolveRelativeStatic('one.md', '/pixel.svg')).toBeNull()
    expect(resolveRelativeStatic('one.md', 'https://example.com/pixel.png')).toBeNull()
  })
})
