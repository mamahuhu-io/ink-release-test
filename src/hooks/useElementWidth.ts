import { useEffect, useState, type RefObject } from 'react'

export const DEFAULT_DIAGRAM_WIDTH = 800
const WIDTH_BUCKET_SIZE = 64
const MIN_WIDTH_BUCKET = 320

/** Measures a visible element and reports a stable bucket to avoid render storms. */
export function useElementWidth(
  ref: RefObject<HTMLElement | null>,
  fallback = DEFAULT_DIAGRAM_WIDTH,
): number {
  const [width, setWidth] = useState(fallback)

  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return

    const measure = () => {
      const next = element.getBoundingClientRect().width
      if (next <= 0) return
      setWidth(previous => (Math.abs(next - previous) < 1 ? previous : next))
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])

  return Math.max(MIN_WIDTH_BUCKET, Math.round(width / WIDTH_BUCKET_SIZE) * WIDTH_BUCKET_SIZE)
}
