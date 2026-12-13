import { useLayoutEffect, useRef } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import type { NavigatorTab } from './settings'

interface Props {
  hasFiles: boolean
  tab: NavigatorTab
  onTabChange: (tab: NavigatorTab) => void
  fileTree: ReactNode
  outline: ReactNode
  hasDoc: boolean
  embedded?: boolean
}

export function Navigator({
  hasFiles,
  tab,
  onTabChange,
  fileTree,
  outline,
  hasDoc,
  embedded = false,
}: Props) {
  const filesRef = useRef<HTMLButtonElement>(null)
  const outlineRef = useRef<HTMLButtonElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const scrollTops = useRef<Record<NavigatorTab, number>>({
    files: 0,
    outline: 0,
  })

  const scrollContainer = (): HTMLElement | null => {
    if (!embedded) return bodyRef.current
    return (
      bodyRef.current?.closest<HTMLElement>('.mobile-drawer__body') ??
      bodyRef.current
    )
  }

  useLayoutEffect(() => {
    const container = scrollContainer()
    if (container) container.scrollTop = scrollTops.current[tab]
  }, [tab])

  const focusTab = (next: NavigatorTab) => {
    if (next === 'files') filesRef.current?.focus()
    else outlineRef.current?.focus()
  }

  const selectTab = (next: NavigatorTab) => {
    if (next === tab) {
      focusTab(next)
      return
    }
    const container = scrollContainer()
    if (container) scrollTops.current[tab] = container.scrollTop
    onTabChange(next)
    focusTab(next)
  }

  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    selectTab(tab === 'files' ? 'outline' : 'files')
  }

  const showOutline = hasDoc && (!hasFiles || tab === 'outline')
  const outlinePanel = showOutline ? (
    outline
  ) : (
    <p className="navigator__empty">打开文档后显示大纲。</p>
  )

  return (
    <nav
      className={`navigator${embedded ? ' navigator--embedded' : ''}`}
      aria-label="导航"
    >
      {hasFiles ? (
        <div className="navigator__tabs" role="tablist" aria-label="导航视图">
          <button
            ref={filesRef}
            type="button"
            role="tab"
            id="navigator-tab-files"
            aria-selected={tab === 'files'}
            aria-controls="navigator-panel"
            className={`navigator__tab${tab === 'files' ? ' is-active' : ''}`}
            onClick={() => selectTab('files')}
            onKeyDown={onTabKeyDown}
          >
            文件
          </button>
          <button
            ref={outlineRef}
            type="button"
            role="tab"
            id="navigator-tab-outline"
            aria-selected={tab === 'outline'}
            aria-controls="navigator-panel"
            className={`navigator__tab${tab === 'outline' ? ' is-active' : ''}`}
            onClick={() => selectTab('outline')}
            onKeyDown={onTabKeyDown}
          >
            大纲
          </button>
        </div>
      ) : null}

      {!hasFiles && !embedded ? (
        <div className="outline__title navigator__title">大纲</div>
      ) : null}

      <div
        ref={bodyRef}
        id="navigator-panel"
        className="navigator__body"
        role={hasFiles ? 'tabpanel' : undefined}
        aria-labelledby={
          hasFiles
            ? tab === 'files'
              ? 'navigator-tab-files'
              : 'navigator-tab-outline'
            : undefined
        }
      >
        {hasFiles ? (
          <>
            {/* Both panels stay mounted so expansions and scroll survive. */}
            <div hidden={tab !== 'files'}>{fileTree}</div>
            <div hidden={tab !== 'outline'}>{outlinePanel}</div>
          </>
        ) : (
          outlinePanel
        )}
      </div>
    </nav>
  )
}
