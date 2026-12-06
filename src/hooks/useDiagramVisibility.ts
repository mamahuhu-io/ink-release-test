import { useEffect, useRef, useState } from 'react'

const callbacks = new Map<Element, (visible: boolean) => void>()
let observer: IntersectionObserver | undefined
function observe(element: Element, update: (visible: boolean) => void): () => void {
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) callbacks.get(entry.target)?.(entry.isIntersecting)
  }, { rootMargin: '200px' })
  callbacks.set(element, update)
  observer.observe(element)
  return () => {
    observer?.unobserve(element)
    callbacks.delete(element)
    if (!callbacks.size) { observer?.disconnect(); observer = undefined }
  }
}

/** Only diagrams subscribe; ordinary document blocks incur no observation work. */
export function useDiagramVisibility() {
  const ref = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return
    return observe(ref.current, setVisible)
  }, [])
  return { ref, visible }
}
