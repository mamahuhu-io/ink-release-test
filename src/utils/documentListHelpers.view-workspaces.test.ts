import { describe, expect, it } from 'vitest'
import type { ViewFile, WorkspaceIdentity } from '../types'
import { makeEntry } from '../test-utils/documentListTestUtils'
import { buildRelationshipGroups, filterEntries } from './documentListHelpers'

function workspace(path: string, label: string): WorkspaceIdentity {
  return {
    id: label.toLowerCase(),
    label,
    alias: label.toLowerCase(),
    path,
    shortLabel: label.slice(0, 2).toUpperCase(),
    color: null,
    icon: null,
    available: true,
  }
}

function focusView(rootPath: string, label: string, relationshipTarget = 'podcast'): ViewFile {
  return {
    filename: 'focus.yml',
    rootPath,
    workspace: workspace(rootPath, label),
    definition: {
      name: `${label} Focus`,
      icon: null,
      color: null,
      sort: null,
      filters: { all: [{ field: 'belongs_to', op: 'contains', value: relationshipTarget }] },
    },
  }
}

describe('view filtering across workspaces', () => {
  it('matches duplicate view filenames by root path and searches every mounted workspace', () => {
    const personal = workspace('/personal', 'Personal')
    const team = workspace('/team', 'Team')
    const entries = [
      makeEntry({
        title: 'Personal Essay',
        path: '/personal/essay.md',
        isA: 'Note',
        relationships: { belongs_to: ['[[newsletter]]'] },
        workspace: personal,
      }),
      makeEntry({
        title: 'Team Essay',
        path: '/team/essay.md',
        isA: 'Note',
        relationships: { belongs_to: ['[[podcast]]'] },
        workspace: team,
      }),
    ]

    const result = filterEntries(
      entries,
      { kind: 'view', filename: 'focus.yml', rootPath: '/personal' },
      { views: [focusView('/personal', 'Personal'), focusView('/team', 'Team', 'newsletter')] },
    )

    expect(result.map((entry) => entry.title)).toEqual(['Team Essay'])
  })
})


it('resolves backlinks using source workspace and explicit workspace aliases', () => {
  const personal = makeEntry({ path: '/personal/note.md', filename: 'note.md', title: 'Personal', workspace: workspace('/personal', 'Personal') })
  const team = makeEntry({ path: '/team/note.md', filename: 'note.md', title: 'Team', workspace: workspace('/team', 'Team') })
  const source = makeEntry({ path: '/team/source.md', workspace: team.workspace, outgoingLinks: ['note'] })
  const explicit = makeEntry({ path: '/team/explicit.md', workspace: team.workspace, outgoingLinks: ['personal/note'] })
  const entries = [personal, team, source, explicit]
  expect(buildRelationshipGroups(team, entries).find(group => group.label === 'Backlinks')?.entries).toEqual([source])
  expect(buildRelationshipGroups(personal, entries).find(group => group.label === 'Backlinks')?.entries).toEqual([explicit])
})
