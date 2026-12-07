import { describe, expect, it } from 'vitest'
import { resolveLocalAssetPath } from '../../src/md/assetPath'

describe('resolveLocalAssetPath', () => {
  it('resolves relative paths and normalizes ..', () => {
    expect(resolveLocalAssetPath('/docs/a/b.md', 'img/pic.png')).toBe('/docs/a/img/pic.png')
    expect(resolveLocalAssetPath('/docs/a/b.md', '../img/pic.png')).toBe('/docs/img/pic.png')
    expect(resolveLocalAssetPath('/docs/a/b.md', '..\\img\\pic.png')).toBe('/docs/img/pic.png')
  })

  it('handles spaces, #, ?, % and encoded characters', () => {
    expect(resolveLocalAssetPath('/docs/a.md', 'my image.png')).toBe('/docs/my image.png')
    expect(resolveLocalAssetPath('/docs/a.md', 'my%20image.png?raw=1#frag')).toBe(
      '/docs/my image.png',
    )
    expect(resolveLocalAssetPath('/docs/a.md', '100%25.png')).toBe('/docs/100%.png')
    expect(resolveLocalAssetPath('/docs/a.md', '100%.png')).toBe('/docs/100%.png')
    expect(resolveLocalAssetPath('/docs/a.md', 'file%23name.png')).toBe('/docs/file#name.png')
  })

  it('rejects absolute, remote and directory-escaping paths', () => {
    expect(resolveLocalAssetPath('/docs/a.md', '/etc/passwd')).toBeNull()
    expect(resolveLocalAssetPath('/docs/a.md', 'https://example.com/x.png')).toBeNull()
    expect(resolveLocalAssetPath('/docs/a.md', 'data:image/png;base64,AA')).toBeNull()
    expect(resolveLocalAssetPath('relative/a.md', '../outside.png')).toBeNull()
  })

  it('supports Windows drive paths', () => {
    expect(resolveLocalAssetPath('C:\\docs\\a.md', 'img\\pic.png')).toBe('C:/docs/img/pic.png')
    expect(resolveLocalAssetPath('C:\\docs\\a.md', '..\\..\\x.png')).toBe('C:/x.png')
  })
})
