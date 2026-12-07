export type CopyResult = 'copied' | 'manual'

/**
 * Clipboard API -> execCommand -> manual fallback. Returns "manual" when the
 * browser refuses both programmatic paths; the caller shows a selectable copy.
 */
export async function copyTextToClipboard(text: string): Promise<CopyResult> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return 'copied'
    }
  } catch {
    // fall through
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    textarea.remove()
    if (copied) return 'copied'
  } catch {
    // fall through
  }

  return 'manual'
}
