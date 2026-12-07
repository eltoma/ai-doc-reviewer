export interface ServerEntry {
  source: string
  name: string
}

interface FilePayload {
  ok: boolean
  data?: {
    text: string
    name: string
    displayPath: string
    absolutePath: string
  }
  error?: { message?: string }
}

/** Loads the document passed by `open`/`serve` through the local server. */
export async function loadServerEntry(): Promise<ServerEntry | null> {
  const target = new URLSearchParams(window.location.search).get('path')
  if (!target) return null

  const response = await fetch(`/api/file?path=${encodeURIComponent(target)}`)
  const payload = (await response.json()) as FilePayload
  if (!payload.ok || !payload.data) {
    throw new Error(payload.error?.message ?? '无法读取文件')
  }
  return {
    source: payload.data.text,
    name: payload.data.displayPath || payload.data.name,
  }
}
