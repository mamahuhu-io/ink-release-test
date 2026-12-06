import { useEffect, useRef } from 'react'

/** Stop frontend triggers while the native coordinator saves and drains Git tasks. */
export function useSyncExitState() {
  const exiting = useRef(false)
  useEffect(() => {
    const start = () => { exiting.current = true }
    const cancel = () => { exiting.current = false }
    globalThis.window.addEventListener('ink:exit-started', start)
    globalThis.window.addEventListener('ink:exit-cancelled', cancel)
    return () => {
      globalThis.window.removeEventListener('ink:exit-started', start)
      globalThis.window.removeEventListener('ink:exit-cancelled', cancel)
    }
  }, [])
  return exiting
}
