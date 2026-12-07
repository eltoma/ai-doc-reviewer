import { sha256 } from 'js-sha256'
import { normalizeSource } from './lines'

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** SHA-256 of the UTF-8 bytes; falls back when SubtleCrypto is unavailable. */
export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text)
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
    return toHex(new Uint8Array(digest))
  }
  return sha256(text)
}

/** Pure-JS fallback, exported so tests can verify it matches SubtleCrypto. */
export function sha256Fallback(text: string): string {
  return sha256(text)
}

/** contentHash = SHA-256 of the BOM-stripped, EOL-normalized source. */
export function contentHashOf(source: string): Promise<string> {
  return sha256Hex(normalizeSource(source))
}
