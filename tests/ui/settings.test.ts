import { describe, expect, it } from 'vitest'
import {
  ANNOTATION_WIDTH_DEFAULT,
  ANNOTATION_WIDTH_MAX,
  ANNOTATION_WIDTH_MIN,
  DEFAULT_SETTINGS,
  LEGACY_REMOTE_KEY,
  MIN_DOCUMENT_WIDTH,
  SETTINGS_KEY,
  effectiveAnnotationWidth,
  loadSettings,
  parseSettings,
  saveSettings,
  serializeSettings,
  type SettingsStorage,
} from '../../src/ui/settings'

function createStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  const storage: SettingsStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value)
    },
    removeItem: (key) => {
      values.delete(key)
    },
  }
  return { storage, values }
}

describe('parseSettings', () => {
  it('falls back to defaults for missing or malformed payloads', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('not json')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings(JSON.stringify({ version: 2 }))).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings(JSON.stringify([]))).toEqual(DEFAULT_SETTINGS)
  })

  it('accepts valid fields and clamps the annotation width', () => {
    const settings = parseSettings(
      JSON.stringify({
        version: 1,
        viewMode: 'source',
        navigatorTab: 'outline',
        annotationWidth: 9999,
        navigatorCollapsed: true,
        annotationsCollapsed: true,
        remoteDiagrams: true,
        unknown: 'ignored',
      }),
    )
    expect(settings).toEqual({
      version: 1,
      viewMode: 'source',
      navigatorTab: 'outline',
      annotationWidth: ANNOTATION_WIDTH_MAX,
      navigatorCollapsed: true,
      annotationsCollapsed: true,
      remoteDiagrams: true,
    })
    expect(
      parseSettings(
        JSON.stringify({ version: 1, annotationWidth: 1 }),
      ).annotationWidth,
    ).toBe(ANNOTATION_WIDTH_MIN)
    expect(
      parseSettings(
        JSON.stringify({ version: 1, annotationWidth: 'wide' }),
      ).annotationWidth,
    ).toBe(ANNOTATION_WIDTH_DEFAULT)
  })

  it('migrates the legacy remote-diagram switch when settings are absent', () => {
    expect(parseSettings(null, '1').remoteDiagrams).toBe(true)
    expect(parseSettings(null, '0').remoteDiagrams).toBe(false)
    expect(parseSettings('not json', '1').remoteDiagrams).toBe(true)
  })
})

describe('effectiveAnnotationWidth', () => {
  it('keeps the stored width on wide screens', () => {
    expect(effectiveAnnotationWidth(640, 1440)).toBe(640)
    expect(effectiveAnnotationWidth(376, 1440)).toBe(376)
  })

  it('reserves a readable document column on narrower desktops', () => {
    const at1280 = effectiveAnnotationWidth(640, 1280)
    expect(at1280).toBeLessThan(640)
    expect(1280 - 236 - 60 - 56 - at1280).toBeGreaterThanOrEqual(
      MIN_DOCUMENT_WIDTH,
    )

    const at1101 = effectiveAnnotationWidth(640, 1101)
    expect(1101 - 210 - 44 - 40 - at1101).toBeGreaterThanOrEqual(
      MIN_DOCUMENT_WIDTH,
    )
  })

  it('returns the clamped preference when the rail is hidden', () => {
    expect(effectiveAnnotationWidth(640, 900)).toBe(640)
    expect(effectiveAnnotationWidth(9999, 1440)).toBe(ANNOTATION_WIDTH_MAX)
  })
})

describe('loadSettings / saveSettings', () => {
  it('round-trips a settings document', () => {
    const { storage } = createStorage()
    const settings = {
      ...DEFAULT_SETTINGS,
      viewMode: 'source' as const,
      annotationWidth: 520,
    }
    saveSettings(settings, storage)
    expect(loadSettings(storage)).toEqual(settings)
    expect(storage.getItem(SETTINGS_KEY)).toBe(serializeSettings(settings))
  })

  it('writes migrated settings once and removes the legacy key', () => {
    const { storage, values } = createStorage({ [LEGACY_REMOTE_KEY]: '1' })
    const settings = loadSettings(storage)
    expect(settings.remoteDiagrams).toBe(true)
    expect(values.has(LEGACY_REMOTE_KEY)).toBe(false)
    expect(values.has(SETTINGS_KEY)).toBe(true)
  })

  it('never throws when storage is unavailable or broken', () => {
    const broken: SettingsStorage = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
      removeItem: () => {
        throw new Error('denied')
      },
    }
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS)
    expect(() => saveSettings(DEFAULT_SETTINGS, broken)).not.toThrow()
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS)
  })
})
