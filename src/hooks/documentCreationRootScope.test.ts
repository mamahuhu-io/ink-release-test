import { expect, it } from 'vitest'
import { resolveNewDocument } from './documentCreationPlans'

it('creates in the explicit directory despite obsolete mount metadata', () => {
  const roots = [{ path: '/team', label: 'Team', available: true, mounted: false }]
  const result = resolveNewDocument({ title: 'Topic', documentRootPath: '/personal', preferredCreationRootPath: '/team', documentRoots: roots })
  expect(result.entry.path).toBe('/team/topic.md')
  expect(result.entry.workspace?.path).toBe('/team')
})

it('preserves the existing fallback when the requested directory is unavailable', () => {
  const roots = [{ path: '/team', label: 'Team', available: false }]
  const result = resolveNewDocument({ title: 'Topic', documentRootPath: '/personal', preferredCreationRootPath: '/team', documentRoots: roots })
  expect(result.entry.path).toBe('/personal/topic.md')
})
