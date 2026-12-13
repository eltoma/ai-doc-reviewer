import { useEffect, useRef } from 'react'
import type { Annotation } from '../core/types'
import { markAnnotations } from './marking'

interface Props {
  source: string
  annotations: Annotation[]
}

export function SourceView({ source, annotations }: Props) {
  const rootRef = useRef<HTMLElement>(null)
  const lines = source.split(/\r\n|\r|\n/)

  useEffect(() => {
    if (rootRef.current) markAnnotations(rootRef.current, annotations)
  }, [source, annotations])

  return (
    <article ref={rootRef} className="doc doc--source">
      <ol className="source">
        {lines.map((line, index) => (
          <li
            key={index}
            className="source__line"
            data-line={index + 1}
            data-line-end={index + 1}
          >
            <span className="source__number" aria-hidden="true">
              {index + 1}
            </span>
            <span className="source__text">{line || ' '}</span>
          </li>
        ))}
      </ol>
    </article>
  )
}
