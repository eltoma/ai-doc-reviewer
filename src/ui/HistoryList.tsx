import { useMemo } from 'react'
import { draftKey, parseDraft } from '../core'
import {
  canReopenHistory,
  formatHistoryTime,
  historyIdentity,
  type HistoryEntry,
  type HistoryOrigin,
} from './history'

const ORIGIN_LABELS: Record<HistoryOrigin, string> = {
  server: '本地服务',
  browser: '本地文件',
  paste: '粘贴文本',
}

interface Props {
  entries: HistoryEntry[]
  onOpen: (entry: HistoryEntry) => void
  onRemove: (entry: HistoryEntry) => void
  onClear: () => void
}

export function HistoryList({ entries, onOpen, onRemove, onClear }: Props) {
  const counts = useMemo(() => {
    const result = new Map<string, number>()
    for (const entry of entries) {
      let count = 0
      try {
        count = parseDraft(
          localStorage.getItem(draftKey(entry.contentHash)),
        ).length
      } catch {
        // Storage can be unavailable; show the entry without a count.
      }
      result.set(historyIdentity(entry), count)
    }
    return result
  }, [entries])

  if (entries.length === 0) return null

  return (
    <section className="history" aria-label="最近打开">
      <div className="history__head">
        <h2>最近打开</h2>
        <button type="button" className="history__clear" onClick={onClear}>
          清空历史
        </button>
      </div>
      <ul className="history__list">
        {entries.map((entry) => {
          const identity = historyIdentity(entry)
          const available = canReopenHistory(entry)
          return (
            <li key={identity} className="history__row">
              <button
                type="button"
                className="history__open"
                disabled={!available}
                title={entry.sourcePath ?? entry.name}
                onClick={() => onOpen(entry)}
              >
                <span className="history__name">{entry.name}</span>
                <span className="history__meta">
                  {ORIGIN_LABELS[entry.origin]}
                  {entry.sourcePath ? ` · ${entry.sourcePath}` : ''} ·{' '}
                  {formatHistoryTime(entry.lastOpenedAt)} ·{' '}
                  {counts.get(identity) ?? 0} 条批注
                  {available ? '' : ' · 无法恢复'}
                </span>
              </button>
              <button
                type="button"
                className="history__remove"
                aria-label={`移除 ${entry.name}`}
                onClick={() => onRemove(entry)}
              >
                ×
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
