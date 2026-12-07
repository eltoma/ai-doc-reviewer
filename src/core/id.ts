let counter = 0

function randomHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** UUID when available; non-secure contexts fall back to getRandomValues/counter. */
export function createId(): string {
  const cryptoObject = globalThis.crypto
  if (cryptoObject?.randomUUID) return cryptoObject.randomUUID()
  if (cryptoObject?.getRandomValues) {
    const bytes = new Uint8Array(16)
    cryptoObject.getRandomValues(bytes)
    return randomHex(bytes)
  }
  counter += 1
  return `local-${Date.now().toString(36)}-${counter}`
}
