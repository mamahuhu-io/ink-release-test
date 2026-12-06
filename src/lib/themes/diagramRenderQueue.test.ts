import { describe, expect, it, vi } from 'vitest'
import { createDiagramRenderQueue } from './diagramRenderQueue'

describe('bounded per-instance diagram cache', () => {
  it('reuses identical instance/palette output without sharing SVG IDs across instances', async () => {
    const queue = createDiagramRenderQueue(2, 100)
    const render = vi.fn(async () => '<svg id="a"/>')
    expect(await queue.render('a:light:source', render, () => true)).toContain('id="a"')
    await queue.render('a:light:source', render, () => true)
    expect(render).toHaveBeenCalledTimes(1)
    await queue.render('b:light:source', render, () => true)
    expect(render).toHaveBeenCalledTimes(2)
    await queue.render('c:light:source', render, () => true)
    await queue.render('a:light:source', render, () => true)
    expect(render).toHaveBeenCalledTimes(4)
  })
  it('skips stale queued work and never caches oversized SVG', async () => {
    const queue = createDiagramRenderQueue(2, 4)
    const render = vi.fn(async () => '<svg/>')
    await expect(queue.render('old', render, () => false)).rejects.toThrow('Obsolete')
    expect(render).not.toHaveBeenCalled()
    await queue.render('large', render, () => true)
    await queue.render('large', render, () => true)
    expect(render).toHaveBeenCalledTimes(2)
  })
})
