import type { ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

export function MobileDrawer({ title, onClose, children }: Props) {
  return (
    <>
      <div className="mobile-drawer__backdrop" onMouseDown={onClose} />
      <section className="mobile-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="mobile-drawer__head">
          <strong>{title}</strong>
          <button type="button" onClick={onClose}>
            关闭
          </button>
        </div>
        <div className="mobile-drawer__body">{children}</div>
      </section>
    </>
  )
}
