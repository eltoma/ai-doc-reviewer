import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

export function MobileDrawer({ title, onClose, children }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <>
      <div className="mobile-drawer__backdrop" onMouseDown={onClose} />
      <section className="mobile-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="mobile-drawer__head">
          <strong>{title}</strong>
          <button ref={closeRef} type="button" onClick={onClose}>
            关闭
          </button>
        </div>
        <div className="mobile-drawer__body">{children}</div>
      </section>
    </>
  )
}
