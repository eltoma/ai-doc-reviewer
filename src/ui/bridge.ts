export interface DirEntry {
  name: string
  path: string
  kind: 'file' | 'directory'
}

export interface DirListing {
  absolutePath: string
  displayPath: string
  entries: DirEntry[]
}

export interface ServerFilePayload {
  text: string
  name: string
  displayPath: string
  absolutePath: string
}

export type ServerEntry =
  | { kind: 'file'; source: string; name: string; absolutePath: string }
  | { kind: 'directory'; root: string; displayPath: string }

interface ApiEnvelope<T> {
  ok: boolean
  data?: T
  error?: { code?: string; message?: string }
}

async function fetchApi<T>(url: string): Promise<T> {
  const response = await fetch(url)
  const payload = (await response.json()) as ApiEnvelope<T>
  if (!payload.ok || !payload.data) {
    throw new Error(payload.error?.message ?? '请求失败')
  }
  return payload.data
}

export function fetchServerFile(path: string): Promise<ServerFilePayload> {
  return fetchApi<ServerFilePayload>(`/api/file?path=${encodeURIComponent(path)}`)
}

export function fetchDirectory(path: string): Promise<DirListing> {
  return fetchApi<DirListing>(`/api/dir?path=${encodeURIComponent(path)}`)
}

/** Loads the file or directory passed by `open`/`serve` through the server. */
export async function loadServerEntry(): Promise<ServerEntry | null> {
  const params = new URLSearchParams(window.location.search)
  const file = params.get('path')
  if (file) {
    const data = await fetchServerFile(file)
    return {
      kind: 'file',
      source: data.text,
      name: data.displayPath || data.name,
      absolutePath: data.absolutePath,
    }
  }

  const directory = params.get('dir')
  if (directory) {
    const listing = await fetchDirectory(directory)
    return {
      kind: 'directory',
      root: listing.absolutePath,
      displayPath: listing.displayPath,
    }
  }

  return null
}

export function relativeToRoot(root: string, filePath: string): string {
  const normalized = root.replace(/[\\/]+$/, '')
  if (
    filePath.startsWith(`${normalized}/`) ||
    filePath.startsWith(`${normalized}\\`)
  ) {
    return filePath.slice(normalized.length + 1)
  }
  return filePath.split(/[\\/]/).pop() ?? filePath
}
