export type HistoryOrigin = 'server' | 'browser' | 'paste'

export interface HistoryEntry {
  contentHash: string
  name: string
  origin: HistoryOrigin
  sourcePath?: string
  sourceSnapshot?: string
  lastOpenedAt: number
}

export interface HistoryStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const HISTORY_KEY = 'adr:history'
export const HISTORY_VERSION = 1
export const HISTORY_LIMIT = 20
export const HISTORY_SNAPSHOT_LIMIT = 256 * 1024
export const HISTORY_SNAPSHOT_TOTAL_LIMIT = 2 * 1024 * 1024

const ORIGINS: HistoryOrigin[] = ['server', 'browser', 'paste']

export function historyIdentity(entry: HistoryEntry): string {
  const path = entry.sourcePath?.trim()
  return path ? `path:${path}` : `content:${entry.contentHash}`
}

export function createHistoryEntry(input: {
  contentHash: string
  name: string
  origin: HistoryOrigin
  source: string
  sourcePath?: string | undefined
  now?: number
}): HistoryEntry {
  const entry: HistoryEntry = {
    contentHash: input.contentHash,
    name: input.name,
    origin: input.origin,
    lastOpenedAt: input.now ?? Date.now(),
  }
  if (input.sourcePath) entry.sourcePath = input.sourcePath
  if (input.source.length <= HISTORY_SNAPSHOT_LIMIT) {
    entry.sourceSnapshot = input.source
  }
  return entry
}

function pruneSnapshotBudget(entries: HistoryEntry[]): HistoryEntry[] {
  let total = entries.reduce(
    (sum, entry) => sum + (entry.sourceSnapshot?.length ?? 0),
    0,
  )
  if (total <= HISTORY_SNAPSHOT_TOTAL_LIMIT) return entries

  // Drop the oldest snapshots first, keeping metadata for reopening later.
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index]
    if (!entry?.sourceSnapshot) continue
    total -= entry.sourceSnapshot.length
    const trimmed: HistoryEntry = { ...entry }
    delete trimmed.sourceSnapshot
    entries = entries.map((item, itemIndex) =>
      itemIndex === index ? trimmed : item,
    )
    if (total <= HISTORY_SNAPSHOT_TOTAL_LIMIT) break
  }
  return entries
}

export function upsertHistory(
  entries: readonly HistoryEntry[],
  entry: HistoryEntry,
): HistoryEntry[] {
  const identity = historyIdentity(entry)
  const next = entries.filter(
    (existing) => historyIdentity(existing) !== identity,
  )
  next.push(entry)
  next.sort((left, right) => right.lastOpenedAt - left.lastOpenedAt)
  return pruneSnapshotBudget(next.slice(0, HISTORY_LIMIT))
}

export function removeHistoryEntry(
  entries: readonly HistoryEntry[],
  target: HistoryEntry,
): HistoryEntry[] {
  const identity = historyIdentity(target)
  return entries.filter((entry) => historyIdentity(entry) !== identity)
}

export function canReopenHistory(entry: HistoryEntry): boolean {
  return Boolean(entry.sourcePath || entry.sourceSnapshot)
}

function toEntry(value: unknown): HistoryEntry | null {
  if (!value || typeof value !== 'object') return null
  const item = value as Record<string, unknown>
  if (
    typeof item.contentHash !== 'string' ||
    !item.contentHash ||
    typeof item.name !== 'string' ||
    typeof item.origin !== 'string' ||
    !ORIGINS.includes(item.origin as HistoryOrigin) ||
    typeof item.lastOpenedAt !== 'number' ||
    !Number.isFinite(item.lastOpenedAt) ||
    (item.sourcePath !== undefined && typeof item.sourcePath !== 'string') ||
    (item.sourceSnapshot !== undefined && typeof item.sourceSnapshot !== 'string')
  ) {
    return null
  }

  const entry: HistoryEntry = {
    contentHash: item.contentHash,
    name: item.name,
    origin: item.origin as HistoryOrigin,
    lastOpenedAt: item.lastOpenedAt,
  }
  if (typeof item.sourcePath === 'string' && item.sourcePath) {
    entry.sourcePath = item.sourcePath
  }
  if (
    typeof item.sourceSnapshot === 'string' &&
    item.sourceSnapshot.length <= HISTORY_SNAPSHOT_LIMIT
  ) {
    entry.sourceSnapshot = item.sourceSnapshot
  }
  return entry
}

/** Parses stored history, dropping malformed entries and duplicate identities. */
export function parseHistory(raw: string | null): HistoryEntry[] {
  if (!raw) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!parsed || typeof parsed !== 'object') return []
  const data = parsed as { version?: unknown; entries?: unknown }
  if (data.version !== HISTORY_VERSION || !Array.isArray(data.entries)) {
    return []
  }

  const entries: HistoryEntry[] = []
  for (const value of data.entries) {
    const entry = toEntry(value)
    if (entry) entries.push(entry)
  }
  entries.sort((left, right) => right.lastOpenedAt - left.lastOpenedAt)

  const seen = new Set<string>()
  const unique: HistoryEntry[] = []
  for (const entry of entries) {
    const identity = historyIdentity(entry)
    if (seen.has(identity)) continue
    seen.add(identity)
    unique.push(entry)
  }
  return pruneSnapshotBudget(unique.slice(0, HISTORY_LIMIT))
}

export function serializeHistory(entries: readonly HistoryEntry[]): string {
  return JSON.stringify({
    version: HISTORY_VERSION,
    entries: entries.slice(0, HISTORY_LIMIT),
  })
}

function browserStorage(): HistoryStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function loadHistory(
  storage: HistoryStorage | null = browserStorage(),
): HistoryEntry[] {
  if (!storage) return []
  try {
    return parseHistory(storage.getItem(HISTORY_KEY))
  } catch {
    return []
  }
}

export function saveHistory(
  entries: readonly HistoryEntry[],
  storage: HistoryStorage | null = browserStorage(),
): void {
  if (!storage) return
  try {
    storage.setItem(HISTORY_KEY, serializeHistory(entries))
  } catch {
    // History is a convenience; quota or privacy-mode failures must not block
    // opening a document.
  }
}

export function formatHistoryTime(
  timestamp: number,
  now: number = Date.now(),
): string {
  const delta = Math.max(0, now - timestamp)
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour

  if (delta < minute) return '刚刚'
  if (delta < hour) return `${Math.floor(delta / minute)} 分钟前`
  if (delta < day) return `${Math.floor(delta / hour)} 小时前`
  if (delta < 7 * day) return `${Math.floor(delta / day)} 天前`
  return new Date(timestamp).toLocaleDateString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
  })
}
