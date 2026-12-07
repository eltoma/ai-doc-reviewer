/**
 * Resolves a relative Markdown image path against the document location
 * without relying on `file://` URL parsing, which mangles Windows paths,
 * spaces, `#`, `?` and literal `%` sequences. Returns an absolute filesystem
 * path (POSIX or drive-letter form) or null when the path must not be read.
 */
export function resolveLocalAssetPath(
  sourcePath: string,
  src: string,
): string | null {
  const trimmed = src.trim()
  if (!trimmed || trimmed.startsWith('/') || trimmed.startsWith('\\')) return null
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null

  const withoutQuery = trimmed.split(/[?#]/)[0] ?? ''
  if (!withoutQuery) return null

  let decoded: string
  try {
    decoded = decodeURIComponent(withoutQuery)
  } catch {
    decoded = withoutQuery
  }

  const source = sourcePath.replace(/\\/g, '/')
  const rooted = source.startsWith('/') || /^[A-Za-z]:\//.test(source)
  const segments = source.split('/')
  segments.pop()

  for (const part of decoded.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (segments.length > 1) {
        segments.pop()
      } else if (/^[A-Za-z]:$/.test(segments[0] ?? '')) {
        segments.push('')
      } else if (!rooted) {
        return null
      }
      continue
    }
    segments.push(part)
  }

  const joined = segments.join('/')
  const prefix = joined.startsWith('//') ? '//' : ''
  const resolved = prefix + joined.slice(prefix.length).replace(/\/{2,}/g, '/')
  return resolved && resolved !== '.' ? resolved : null
}
