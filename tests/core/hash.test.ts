import { describe, expect, it } from 'vitest'
import { contentHashOf, sha256Fallback } from '../../src/core/hash'

const HELLO =
  '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'

describe('contentHashOf', () => {
  it('matches the SHA-256 of the normalized source', async () => {
    await expect(contentHashOf('hello')).resolves.toBe(HELLO)
  })

  it('normalizes BOM and line endings before hashing', async () => {
    const bom = String.fromCharCode(0xfeff)
    const crlf = await contentHashOf(`a${String.fromCharCode(13, 10)}b`)
    const bomLf = await contentHashOf(`${bom}a\nb`)
    expect(crlf).toBe(bomLf)
  })

  it('js-sha256 fallback matches SubtleCrypto', async () => {
    await expect(contentHashOf('hello')).resolves.toBe(sha256Fallback('hello'))
  })
})
