import { useEffect, useId, useRef, type ReactNode } from 'react'
import { IconButton } from './ui'

export function Modal({
  title,
  children,
  onClose,
  className = '',
  modal = true,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  className?: string
  modal?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    const previous = document.activeElement
    if (modal) dialog?.showModal()
    else dialog?.show()
    const escape = (event: KeyboardEvent) => {
      if (!modal && event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', escape)
    dialog?.querySelector<HTMLInputElement>('input[type="search"]')?.focus()
    return () => {
      window.removeEventListener('keydown', escape)
      dialog?.close()
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus()
    }
    // Opening owns focus; callback identity changes must not reopen the panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal])
  return (
    <dialog
      ref={ref}
      className={`dialog ${!modal ? 'floating-dialog' : ''} ${className}`}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (!modal || event.key !== 'Tab') return
        const focusable = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), select:not(:disabled), summary, a[href], [tabindex="0"]',
          ),
        ).filter((element) => element.getClientRects().length > 0)
        const first = focusable[0]
        const last = focusable.at(-1)
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <header className="panel-heading">
        <h2 id={titleId}>{title}</h2>
        <IconButton
          icon="close"
          label={`Close ${title.toLowerCase()}`}
          onClick={onClose}
        />
      </header>
      <div
        className="dialog-body"
        role="region"
        aria-label={`${title} content`}
        tabIndex={0}
      >
        {children}
      </div>
    </dialog>
  )
}
