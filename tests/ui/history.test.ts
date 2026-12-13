import { describe, expect, it } from 'vitest'
import {
  HISTORY_LIMIT,
  HISTORY_SNAPSHOT_LIMIT,
  HISTORY_SNAPSHOT_TOTAL_LIMIT,
  canReopenHistory,
  createHistoryEntry,
  formatHistoryTime,
  historyIdentity,
  parseHistory,
  removeHistoryEntry,
  serializeHistory,
  upsertHistory,
  type HistoryEntry,
} from '../../src/ui/history'

function entry(
  overrides: Partial<HistoryEntry> & { contentHash: string },
): HistoryEntry {
  return {
    name: 'doc.md',
    origin: 'browser',
    lastOpenedAt: 1000,
    sourceSnapshot: '# doc',
    ...overrides,
  }
}

describe('historyIdentity', () => {
  it('prefers the source path and falls back to the content hash', () => {
    expect(
      historyIdentity(
        entry({ contentHash: 'abc', sourcePath: '/tmp/a.md' }),
      ),
    ).toBe('path:/tmp/a.md')
    expect(
      historyIdentity(
        entry({ contentHash: 'abc', sourcePath: '  ' }),
      ),
    ).toBe('content:abc')
  })
})

describe('createHistoryEntry', () => {
  it('omits snapshots that exceed the per-entry budget', () => {
    const small = createHistoryEntry({
      contentHash: 'a',
      name: 'a.md',
      origin: 'paste',
      source: 'x'.repeat(HISTORY_SNAPSHOT_LIMIT),
    })
    expect(small.sourceSnapshot).toHaveLength(HISTORY_SNAPSHOT_LIMIT)

    const large = createHistoryEntry({
      contentHash: 'b',
      name: 'b.md',
      origin: 'paste',
      source: 'x'.repeat(HISTORY_SNAPSHOT_LIMIT + 1),
    })
    expect(large.sourceSnapshot).toBeUndefined()
  })
})

describe('upsertHistory', () => {
  it('replaces an entry with the same path and moves it to the front', () => {
    const first = entry({
      contentHash: 'old',
      name: 'old.md',
      sourcePath: '/tmp/a.md',
      lastOpenedAt: 100,
    })
    const second = entry({
      contentHash: 'new',
      name: 'new.md',
      sourcePath: '/tmp/a.md',
      lastOpenedAt: 200,
    })
    const result = upsertHistory([first], second)
    expect(result).toHaveLength(1)
    expect(result[0]?.contentHash).toBe('new')
    expect(result[0]?.name).toBe('new.md')
  })

  it('deduplicates snapshot-only entries by content hash', () => {
    const first = entry({ contentHash: 'abc', lastOpenedAt: 100 })
    const second = entry({ contentHash: 'abc', name: 'new.md', lastOpenedAt: 200 })
    expect(upsertHistory([first], second)).toHaveLength(1)
  })

  it('caps the list and drops the oldest snapshots over the total budget', () => {
    let entries: HistoryEntry[] = []
    const snapshot = 'x'.repeat(HISTORY_SNAPSHOT_LIMIT)
    const count = Math.ceil(
      HISTORY_SNAPSHOT_TOTAL_LIMIT / HISTORY_SNAPSHOT_LIMIT,
    ) + 1
    for (let index = 0; index < count; index += 1) {
      entries = upsertHistory(
        entries,
        entry({
          contentHash: `doc-${index}`,
          sourceSnapshot: snapshot,
          lastOpenedAt: index,
        }),
      )
    }
    expect(entries).toHaveLength(count)
    const snapshotTotal = entries.reduce(
      (sum, item) => sum + (item.sourceSnapshot?.length ?? 0),
      0,
    )
    expect(snapshotTotal).toBeLessThanOrEqual(HISTORY_SNAPSHOT_TOTAL_LIMIT)
    expect(entries[0]?.contentHash).toBe(`doc-${count - 1}`)
    expect(entries[0]?.sourceSnapshot).toBeDefined()

    for (let index = 0; index < HISTORY_LIMIT + 5; index += 1) {
      entries = upsertHistory(
        entries,
        entry({ contentHash: `extra-${index}`, sourceSnapshot: 'small' }),
      )
    }
    expect(entries).toHaveLength(HISTORY_LIMIT)
  })
})

describe('parseHistory / serializeHistory', () => {
  it('round-trips and sorts newest first', () => {
    const older = entry({ contentHash: 'a', lastOpenedAt: 100 })
    const newer = entry({ contentHash: 'b', lastOpenedAt: 200 })
    const parsed = parseHistory(serializeHistory([older, newer]))
    expect(parsed.map((item) => item.contentHash)).toEqual(['b', 'a'])
  })

  it('drops malformed entries and duplicates', () => {
    const raw = JSON.stringify({
      version: 1,
      entries: [
        entry({ contentHash: 'a', lastOpenedAt: 100 }),
        { contentHash: 'broken' },
        entry({ contentHash: 'a', lastOpenedAt: 200 }),
        entry({ contentHash: 'b', origin: 'other' as never }),
      ],
    })
    expect(parseHistory(raw)).toHaveLength(1)
    expect(parseHistory(raw)[0]?.lastOpenedAt).toBe(200)
  })

  it('returns an empty list for wrong versions or bad JSON', () => {
    expect(parseHistory(null)).toEqual([])
    expect(parseHistory('not json')).toEqual([])
    expect(parseHistory(JSON.stringify({ version: 9, entries: [] }))).toEqual([])
  })
})

describe('history helpers', () => {
  it('removes entries by identity', () => {
    const target = entry({ contentHash: 'a', sourcePath: '/tmp/a.md' })
    const other = entry({ contentHash: 'b', sourcePath: '/tmp/b.md' })
    expect(removeHistoryEntry([target, other], target)).toEqual([other])
  })

  it('marks entries reopenable when a path or snapshot exists', () => {
    expect(canReopenHistory(entry({ contentHash: 'a' }))).toBe(true)

    const snapshotless = entry({ contentHash: 'a' })
    delete snapshotless.sourceSnapshot
    expect(canReopenHistory(snapshotless)).toBe(false)

    const pathOnly = entry({ contentHash: 'a', sourcePath: '/tmp/a.md' })
    delete pathOnly.sourceSnapshot
    expect(canReopenHistory(pathOnly)).toBe(true)
  })

  it('formats relative times', () => {
    const now = 1_700_000_000_000
    expect(formatHistoryTime(now - 10_000, now)).toBe('刚刚')
    expect(formatHistoryTime(now - 5 * 60_000, now)).toBe('5 分钟前')
    expect(formatHistoryTime(now - 3 * 3_600_000, now)).toBe('3 小时前')
    expect(formatHistoryTime(now - 2 * 86_400_000, now)).toBe('2 天前')
    expect(formatHistoryTime(now - 30 * 86_400_000, now)).not.toBe('刚刚')
  })
})
