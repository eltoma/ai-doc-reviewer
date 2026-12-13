import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  bodyClassName?: string | undefined
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function MobileDrawer({
  title,
  onClose,
  children,
  bodyClassName,
}: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus()
    return () => {
      previousFocusRef.current?.focus()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== 'Tab') return

      const section = sectionRef.current
      if (!section) return
      const focusables = Array.from(
        section.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((element) => element.offsetParent !== null)
      if (focusables.length === 0) return

      const first = focusables[0]!
      const last = focusables[focusables.length - 1]!
      const active = document.activeElement
      if (event.shiftKey) {
        if (active === first || !section.contains(active)) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last || !section.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <>
      <div className="mobile-drawer__backdrop" onMouseDown={onClose} />
      <section
        ref={sectionRef}
        className="mobile-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="mobile-drawer__head">
          <strong>{title}</strong>
          <button ref={closeRef} type="button" onClick={onClose}>
            关闭
          </button>
        </div>
        <div
          className={`mobile-drawer__body${
            bodyClassName ? ` ${bodyClassName}` : ''
          }`}
        >
          {children}
        </div>
      </section>
    </>
  )
}
