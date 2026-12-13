import { useState } from 'react'
import type { Annotation, AnnotationType } from '../core/types'
import { TYPE_LABELS, TYPE_ORDER } from './labels'
import { ANNOTATION_WIDTH_PRESETS } from './settings'

const PRESET_WIDTHS: readonly number[] = ANNOTATION_WIDTH_PRESETS

export interface AnnotationPatch {
  type?: AnnotationType
  comment?: string
  replacement?: string
}

interface Props {
  annotations: Annotation[]
  onSelect: (id: string) => void
  onUpdate: (id: string, patch: AnnotationPatch) => void
  onDelete: (id: string) => void
  onClear: () => void
  onHover?: ((id: string | null) => void) | undefined
  width?: number | undefined
  onWidthChange?: ((width: number) => void) | undefined
}

export function Sidebar({
  annotations,
  onSelect,
  onUpdate,
  onDelete,
  onClear,
  onHover,
  width,
  onWidthChange,
}: Props) {
  const [confirming, setConfirming] = useState(false)
  const sorted = [...annotations].sort(
    (left, right) => left.lines[0] - right.lines[0] || left.lines[1] - right.lines[1],
  )
  const isPreset = width !== undefined && PRESET_WIDTHS.includes(width)

  return (
    <aside className="sidebar">
      <div className="sidebar__head">
        <h2>
          批注 <span className="sidebar__count">{annotations.length}</span>
        </h2>
        <div className="sidebar__tools">
          {onWidthChange ? (
            <select
              className="sidebar__width"
              aria-label="批注栏宽度"
              value={isPreset ? String(width) : 'custom'}
              onChange={(event) => {
                if (event.target.value !== 'custom') {
                  onWidthChange(Number(event.target.value))
                }
              }}
            >
              {isPreset ? null : (
                <option value="custom" disabled>
                  自定义
                </option>
              )}
              <option value="240">窄</option>
              <option value="376">标准</option>
              <option value="640">宽</option>
            </select>
          ) : null}
          {annotations.length > 0 ? (
            <button
              type="button"
              className="link-danger"
              onClick={() => {
                if (confirming) {
                  onClear()
                  setConfirming(false)
                } else {
                  setConfirming(true)
                }
              }}
            >
              {confirming ? '确认清空？' : '清空全部'}
            </button>
          ) : null}
        </div>
      </div>

      {sorted.length === 0 ? (
        <p className="sidebar__empty">
          还没有批注。选中文字，或在图表右上角点击「批注」。
        </p>
      ) : (
        <ol className="cards">
          {sorted.map((annotation, index) => (
            <li
              key={annotation.id}
              className="card"
              data-card-id={annotation.id}
              onClick={() => onSelect(annotation.id)}
              onMouseEnter={() => onHover?.(annotation.id)}
              onMouseLeave={() => onHover?.(null)}
            >
              <div className="card__head">
                <span className={`badge badge--${annotation.type}`}>{index + 1}</span>
                <select
                  className="card__type-select"
                  data-type={annotation.type}
                  aria-label="批注类型"
                  value={annotation.type}
                  onClick={(event) => event.stopPropagation()}
                  onChange={(event) =>
                    onUpdate(annotation.id, {
                      type: event.target.value as AnnotationType,
                    })
                  }
                >
                  {TYPE_ORDER.map((value) => (
                    <option key={value} value={value}>
                      {TYPE_LABELS[value]}
                    </option>
                  ))}
                </select>
                <span className="card__lines">
                  L{annotation.lines[0]}–{annotation.lines[1]}
                </span>
                <button
                  type="button"
                  className="card__delete"
                  onClick={(event) => {
                    event.stopPropagation()
                    onDelete(annotation.id)
                  }}
                >
                  删除
                </button>
              </div>

              <textarea
                className="card__comment"
                value={annotation.comment}
                placeholder="批注内容"
                aria-label="批注内容"
                rows={2}
                onClick={(event) => event.stopPropagation()}
                onChange={(event) => onUpdate(annotation.id, { comment: event.target.value })}
              />

              {annotation.type === 'suggestion' ? (
                <label
                  className="card__field"
                  onClick={(event) => event.stopPropagation()}
                >
                  <span className="card__field-label">替换建议</span>
                  <textarea
                    className="card__replacement"
                    value={annotation.replacement ?? ''}
                    placeholder="建议替换文本"
                    rows={2}
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) =>
                      onUpdate(annotation.id, { replacement: event.target.value })
                    }
                  />
                </label>
              ) : null}

              <p className="card__quote">
                {annotation.quote.length > 80
                  ? `${annotation.quote.slice(0, 80)}…`
                  : annotation.quote}
              </p>
            </li>
          ))}
        </ol>
      )}
    </aside>
  )
}
