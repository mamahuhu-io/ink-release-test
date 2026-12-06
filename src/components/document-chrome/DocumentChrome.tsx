import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface ChromeTarget {
  target: HTMLDivElement | null
  setTarget: (target: HTMLDivElement | null) => void
}

const ChromeContext = createContext<ChromeTarget | null>(null)

/** Only the destination is shared; editor state and callbacks keep their owners. */
export function DocumentChrome({ className, children }: { className: string; children: ReactNode }) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null)
  const value = useMemo(() => ({ target, setTarget }), [target])
  return <ChromeContext value={value}><div className={className}>{children}</div></ChromeContext>
}

export function DocumentActionSlot() {
  const chrome = useContext(ChromeContext)
  return <div ref={chrome?.setTarget} className="document-tabs__actions" data-no-drag />
}

export function DocumentActionPortal({ children }: { children: ReactNode }) {
  const chrome = useContext(ChromeContext)
  if (!chrome) return <div className="document-actions--standalone">{children}</div>
  return chrome.target ? createPortal(children, chrome.target) : null
}
