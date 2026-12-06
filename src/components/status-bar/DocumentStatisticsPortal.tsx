import { useMemo, useSyncExternalStore, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { AppLocale } from '../../lib/i18n'
import { documentStatistics, selectionStatistics } from '../../utils/documentStatistics'
import { DocumentStatisticsButton } from './DocumentStatistics'
import { useDocumentSelection } from './useDocumentSelection'

let footerTarget: HTMLDivElement | null = null
const targetListeners = new Set<() => void>()
const getTarget = () => footerTarget
const getServerTarget = () => null
function subscribeTarget(listener: () => void) {
  targetListeners.add(listener)
  return () => { targetListeners.delete(listener) }
}
function setTarget(target: HTMLDivElement | null) {
  footerTarget = target
  targetListeners.forEach(listener => listener())
}

export function DocumentStatisticsSlot() {
  return <div ref={setTarget} className="empty:hidden" />
}

/** Keep document state at the editor; only its UI is placed in the footer. */
export function DocumentStatisticsPortal({ content, markdown, rootRef, locale }: {
  content: string
  markdown: boolean
  rootRef: RefObject<HTMLDivElement | null>
  locale?: AppLocale
}) {
  const target = useSyncExternalStore(subscribeTarget, getTarget, getServerTarget)
  const text = useDocumentSelection(rootRef)
  const total = useMemo(() => documentStatistics(content, markdown), [content, markdown])
  const selected = useMemo(() => selectionStatistics(text), [text])
  return target ? createPortal(<DocumentStatisticsButton total={total} selected={selected} locale={locale} />, target) : null
}
