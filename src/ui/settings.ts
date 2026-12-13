export type ViewMode = 'preview' | 'source'
export type NavigatorTab = 'files' | 'outline'

export interface AppSettings {
  version: 1
  viewMode: ViewMode
  navigatorTab: NavigatorTab
  annotationWidth: number
  navigatorCollapsed: boolean
  annotationsCollapsed: boolean
  remoteDiagrams: boolean
}

export const SETTINGS_KEY = 'adr:settings'
export const LEGACY_REMOTE_KEY = 'adr:remote-diagrams'
export const ANNOTATION_WIDTH_MIN = 240
export const ANNOTATION_WIDTH_MAX = 640
export const ANNOTATION_WIDTH_DEFAULT = 376
export const ANNOTATION_WIDTH_PRESETS = [240, 376, 640] as const
export const MIN_DOCUMENT_WIDTH = 420

export const DEFAULT_SETTINGS: AppSettings = {
  version: 1,
  viewMode: 'preview',
  navigatorTab: 'files',
  annotationWidth: ANNOTATION_WIDTH_DEFAULT,
  navigatorCollapsed: false,
  annotationsCollapsed: false,
  remoteDiagrams: false,
}

export interface SettingsStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function clampAnnotationWidth(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return ANNOTATION_WIDTH_DEFAULT
  }
  return Math.min(
    ANNOTATION_WIDTH_MAX,
    Math.max(ANNOTATION_WIDTH_MIN, Math.round(value)),
  )
}

/**
 * The stored width is a preference; the rendered width must leave the document
 * column readable. Mirrors the three-column breakpoints (navigator, gaps,
 * page padding) so a wide saved width cannot collapse the document.
 */
export function effectiveAnnotationWidth(
  stored: unknown,
  viewportWidth: number,
): number {
  const width = clampAnnotationWidth(stored)
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 1100) return width
  const narrow = viewportWidth <= 1180
  const navigator = narrow ? 210 : 236
  const gaps = narrow ? 44 : 60
  const padding = narrow ? 40 : 56
  const available =
    viewportWidth - navigator - gaps - padding - MIN_DOCUMENT_WIDTH
  return clampAnnotationWidth(Math.min(width, available))
}

/** Parses a stored settings document; any invalid shape falls back to defaults. */
export function parseSettings(
  raw: string | null,
  legacyRemote: string | null = null,
): AppSettings {
  const legacyEnabled = legacyRemote === '1'
  if (!raw) {
    return { ...DEFAULT_SETTINGS, remoteDiagrams: legacyEnabled }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ...DEFAULT_SETTINGS, remoteDiagrams: legacyEnabled }
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ...DEFAULT_SETTINGS, remoteDiagrams: legacyEnabled }
  }

  const data = parsed as Record<string, unknown>
  if (data.version !== 1) {
    return { ...DEFAULT_SETTINGS, remoteDiagrams: legacyEnabled }
  }

  return {
    version: 1,
    viewMode: data.viewMode === 'source' ? 'source' : 'preview',
    navigatorTab: data.navigatorTab === 'outline' ? 'outline' : 'files',
    annotationWidth: clampAnnotationWidth(data.annotationWidth),
    navigatorCollapsed:
      typeof data.navigatorCollapsed === 'boolean'
        ? data.navigatorCollapsed
        : false,
    annotationsCollapsed:
      typeof data.annotationsCollapsed === 'boolean'
        ? data.annotationsCollapsed
        : false,
    remoteDiagrams:
      typeof data.remoteDiagrams === 'boolean'
        ? data.remoteDiagrams
        : legacyEnabled,
  }
}

export function serializeSettings(settings: AppSettings): string {
  return JSON.stringify(settings)
}

function browserStorage(): SettingsStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function loadSettings(
  storage: SettingsStorage | null = browserStorage(),
): AppSettings {
  if (!storage) return { ...DEFAULT_SETTINGS }
  try {
    const raw = storage.getItem(SETTINGS_KEY)
    const legacy = storage.getItem(LEGACY_REMOTE_KEY)
    const settings = parseSettings(raw, legacy)
    if (raw === null && legacy !== null) {
      storage.setItem(SETTINGS_KEY, serializeSettings(settings))
      storage.removeItem(LEGACY_REMOTE_KEY)
    }
    return settings
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(
  settings: AppSettings,
  storage: SettingsStorage | null = browserStorage(),
): void {
  if (!storage) return
  try {
    storage.setItem(SETTINGS_KEY, serializeSettings(settings))
  } catch {
    // Settings are a convenience; storage failures must not block reviewing.
  }
}
