/** SVGs retain instance IDs: callers must include the instance identity in the key. */
export function createDiagramRenderQueue(maxEntries = 24, maxBytes = 4 * 1024 * 1024) {
  const cache = new Map<string, { svg: string; bytes: number }>()
  let bytes = 0
  let pending = Promise.resolve()
  function remember(key: string, svg: string): void {
    const size = new TextEncoder().encode(svg).length + new TextEncoder().encode(key).length
    if (size > maxBytes) return
    cache.set(key, { svg, bytes: size })
    bytes += size
    while (cache.size > maxEntries || bytes > maxBytes) {
      const first = cache.entries().next().value
      if (!first) break
      bytes -= first[1].bytes
      cache.delete(first[0])
    }
  }
  return {
    render(key: string, render: () => Promise<string>, active: () => boolean): Promise<string> {
      const task = pending.then(async () => {
        if (!active()) throw new Error('Obsolete diagram render')
        const hit = cache.get(key)
        if (hit) {
          cache.delete(key)
          cache.set(key, hit)
          return hit.svg
        }
        const svg = await render()
        if (active()) remember(key, svg)
        return svg
      })
      pending = task.then(() => undefined, () => undefined)
      return task
    },
  }
}
