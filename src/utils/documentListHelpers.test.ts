import { describe, expect, it } from 'vitest'
import { buildRelationshipGroups, filterEntries } from './documentListHelpers'
import { allSelection, makeEntry, mockEntries } from '../test-utils/documentListTestUtils'
import type { WorkspaceIdentity } from '../types'

const mainWorkspace: WorkspaceIdentity = {
  id: 'main',
  label: 'Main',
  alias: 'main',
  path: '/vault/main',
  shortLabel: 'MA',
  color: 'blue',
  icon: null,
  available: true,
}

const workWorkspace: WorkspaceIdentity = {
  id: 'work',
  label: 'Work',
  alias: 'work',
  path: '/vault/work',
  shortLabel: 'WK',
  color: 'green',
  icon: null,
  available: true,
}

describe('filterEntries', () => {
  it('returns empty for entity selections because entity view uses grouped relationships', () => {
    const result = filterEntries(mockEntries, { kind: 'entity', entry: mockEntries[4] })
    expect(result).toHaveLength(0)
  })

  it('filters section groups by open sub-filter', () => {
    const entries = [
      makeEntry({ path: '/1.md', title: 'Active', isA: 'Project' }),
      makeEntry({ path: '/2.md', title: 'Archived', isA: 'Project', archived: true }),
      makeEntry({ path: '/4.md', title: 'Other', isA: 'Note' }),
    ]

    const result = filterEntries(entries, { kind: 'sectionGroup', type: 'Project' }, { subFilter: 'open' })
    expect(result.map((entry) => entry.title)).toEqual(['Active'])
  })

  it('filters section groups by archived sub-filter', () => {
    const entries = [
      makeEntry({ path: '/1.md', title: 'Active', isA: 'Project' }),
      makeEntry({ path: '/2.md', title: 'Archived', isA: 'Project', archived: true }),
      makeEntry({ path: '/4.md', title: 'Other', isA: 'Note' }),
    ]

    const result = filterEntries(entries, { kind: 'sectionGroup', type: 'Project' }, { subFilter: 'archived' })
    expect(result.map((entry) => entry.title)).toEqual(['Archived'])
  })

  it('defaults section groups to active notes when no sub-filter is provided', () => {
    const entries = [
      makeEntry({ path: '/1.md', title: 'Active', isA: 'Project' }),
      makeEntry({ path: '/2.md', title: 'Archived', isA: 'Project', archived: true }),
      makeEntry({ path: '/4.md', title: 'Other', isA: 'Note' }),
    ]

    const result = filterEntries(entries, { kind: 'sectionGroup', type: 'Project' })
    expect(result.map((entry) => entry.title)).toEqual(['Active'])
  })

  it('filters duplicate type sections by workspace visibility', () => {
    const entries = [
      makeEntry({ path: '/vault/main/project.md', title: 'Project', isA: 'Type', workspace: mainWorkspace, visible: false }),
      makeEntry({ path: '/vault/work/project.md', title: 'Project', isA: 'Type', workspace: workWorkspace, visible: null }),
      makeEntry({ path: '/vault/main/main-project.md', title: 'Main Project', isA: 'Project', workspace: mainWorkspace }),
      makeEntry({ path: '/vault/work/work-project.md', title: 'Work Project', isA: 'Project', workspace: workWorkspace }),
    ]

    const result = filterEntries(entries, { kind: 'sectionGroup', type: 'Project' })
    expect(result.map((entry) => entry.title)).toEqual(['Work Project'])
  })

  it('filters all notes by open sub-filter', () => {
    const entries = [
      makeEntry({ path: '/1.md', title: 'Active', isA: 'Project' }),
      makeEntry({ path: '/2.md', title: 'Archived', isA: 'Project', archived: true }),
      makeEntry({ path: '/4.md', title: 'Other', isA: 'Note' }),
    ]

    const result = filterEntries(entries, allSelection, { subFilter: 'open' })
    expect(result.map((entry) => entry.title)).toEqual(['Active', 'Other'])
  })

  it('filters all notes by archived sub-filter', () => {
    const entries = [
      makeEntry({ path: '/1.md', title: 'Active', isA: 'Project' }),
      makeEntry({ path: '/2.md', title: 'Archived', isA: 'Project', archived: true }),
      makeEntry({ path: '/4.md', title: 'Other', isA: 'Note' }),
    ]

    const result = filterEntries(entries, allSelection, { subFilter: 'archived' })
    expect(result.map((entry) => entry.title)).toEqual(['Archived'])
  })

  it('excludes attachments-folder markdown from the All Notes view', () => {
    const entries = [
      makeEntry({ path: '/vault/note/real-note.md', title: 'Real Note', isA: 'Note' }),
      makeEntry({ path: '/vault/attachments/reference.md', title: 'Attachment Markdown', isA: 'Note' }),
      makeEntry({ path: '/vault/attachments/nested/diagram.md', title: 'Nested Attachment Markdown', isA: 'Note' }),
      makeEntry({ path: 'C:\\Users\\luca\\Vault\\attachments\\windows.md', title: 'Windows Attachment Markdown', isA: 'Note' }),
    ]

    const result = filterEntries(entries, allSelection, { subFilter: 'open' })
    expect(result.map((entry) => entry.title)).toEqual(['Real Note'])
  })

  it('hides PDFs, images, and unsupported files from All Notes by default', () => {
    const entries = [
      makeEntry({ path: '/vault/note.md', filename: 'note.md', title: 'Note', fileKind: 'markdown' }),
      makeEntry({ path: '/vault/Guide.PDF', filename: 'Guide.PDF', title: 'PDF', fileKind: 'binary' }),
      makeEntry({ path: '/vault/Cover.JpG', filename: 'Cover.JpG', title: 'Image', fileKind: 'binary' }),
      makeEntry({ path: '/vault/config.yml', filename: 'config.yml', title: 'Text', fileKind: 'text' }),
      makeEntry({ path: '/vault/archive.zip', filename: 'archive.zip', title: 'Archive', fileKind: 'binary' }),
    ]

    const result = filterEntries(entries, allSelection, { subFilter: 'open' })

    expect(result.map((entry) => entry.title)).toEqual(['Note'])
  })

  it('shows selected non-Markdown categories in All Notes without swallowing PDFs or images into unsupported files', () => {
    const entries = [
      makeEntry({ path: '/vault/note.md', filename: 'note.md', title: 'Note', fileKind: 'markdown' }),
      makeEntry({ path: '/vault/Guide.PDF', filename: 'Guide.PDF', title: 'PDF', fileKind: 'binary' }),
      makeEntry({ path: '/vault/Cover.JpG', filename: 'Cover.JpG', title: 'Image', fileKind: 'binary' }),
      makeEntry({ path: '/vault/config.yml', filename: 'config.yml', title: 'Text', fileKind: 'text' }),
      makeEntry({ path: '/vault/archive.zip', filename: 'archive.zip', title: 'Archive', fileKind: 'binary' }),
    ]

    expect(
      filterEntries(entries, allSelection, {
        subFilter: 'open',
        allDocumentsFileVisibility: {
          pdfs: true,
          images: false,
          unsupported: false,
        },
      }).map((entry) => entry.title),
    ).toEqual(['Note', 'PDF'])
    expect(
      filterEntries(entries, allSelection, {
        subFilter: 'open',
        allDocumentsFileVisibility: {
          pdfs: false,
          images: true,
          unsupported: false,
        },
      }).map((entry) => entry.title),
    ).toEqual(['Note', 'Image'])
    expect(
      filterEntries(entries, allSelection, {
        subFilter: 'open',
        allDocumentsFileVisibility: {
          pdfs: false,
          images: false,
          unsupported: true,
        },
      }).map((entry) => entry.title),
    ).toEqual(['Note', 'Text', 'Archive'])
  })

  it('matches slash-based folder selections against Windows entry paths', () => {
    const entries = [
      makeEntry({ path: 'C:\\Users\\luca\\Vault\\Client Work\\Alpha.md', title: 'Alpha' }),
      makeEntry({ path: 'C:\\Users\\luca\\Vault\\Client Work\\Nested\\Beta.md', title: 'Beta' }),
      makeEntry({ path: 'C:\\Users\\luca\\Vault\\Client Work Archive\\Old.md', title: 'Archive' }),
      makeEntry({ path: 'C:\\Users\\luca\\Vault\\客户\\计划.md', title: 'Unicode' }),
    ]

    expect(filterEntries(entries, { kind: 'folder', path: 'Client Work' }).map((entry) => entry.title)).toEqual(['Alpha', 'Beta'])
    expect(filterEntries(entries, { kind: 'folder', path: '客户' }).map((entry) => entry.title)).toEqual(['Unicode'])
  })

  it('shows only direct root-level files when selecting the document root root folder', () => {
    const entries = [
      makeEntry({ path: '/Users/example/Ink/root-note.md', title: 'Root Note', fileKind: 'markdown' }),
      makeEntry({ path: '/Users/example/Ink/config.json', title: 'config.json', fileKind: 'text' }),
      makeEntry({ path: '/Users/example/Ink/projects/nested.md', title: 'Nested Note', fileKind: 'markdown' }),
      makeEntry({ path: '/Users/example/Ink/assets/logo.png', title: 'Logo', fileKind: 'binary' }),
    ]

    const result = filterEntries(entries, { kind: 'folder', path: '', rootPath: '/Users/example/Ink' })

    expect(result.map((entry) => entry.title)).toEqual(['Root Note', 'config.json'])
  })

  it('keeps same-named folders isolated by selected workspace root', () => {
    const entries = [
      makeEntry({ path: '/Users/luca/Personal/projects/personal.md', title: 'Personal Project' }),
      makeEntry({ path: '/Users/luca/Team/projects/team.md', title: 'Team Project' }),
      makeEntry({ path: '/Users/luca/Team/archive/team.md', title: 'Team Archive' }),
    ]

    const result = filterEntries(entries, {
      kind: 'folder',
      path: 'projects',
      rootPath: '/Users/luca/Team',
    })

    expect(result.map((entry) => entry.title)).toEqual(['Team Project'])
  })

  it('keeps folder browsing independent from All Notes file visibility', () => {
    const entries = [
      makeEntry({ path: '/vault/assets/spec.PDF', filename: 'spec.PDF', title: 'Spec', fileKind: 'binary' }),
      makeEntry({ path: '/vault/assets/logo.PNG', filename: 'logo.PNG', title: 'Logo', fileKind: 'binary' }),
      makeEntry({ path: '/vault/assets/data.sqlite', filename: 'data.sqlite', title: 'Data', fileKind: 'binary' }),
    ]

    const result = filterEntries(entries, { kind: 'folder', path: 'assets' })

    expect(result.map((entry) => entry.title)).toEqual(['Spec', 'Logo', 'Data'])
  })
})

describe('buildRelationshipGroups', () => {
  it('omits computed neighborhood groups when they are absent', () => {
    const standalone = makeEntry({
      path: '/vault/solo.md',
      filename: 'solo.md',
      title: 'Standalone',
      isA: 'Note',
    })

    const groups = buildRelationshipGroups(standalone, [standalone])

    expect(groups).toEqual([])
  })

  it('keeps stale entity views usable when a rapidly switched entry lacks filename metadata', () => {
    const staleEntity = {
      ...makeEntry({
        path: 'C:\\Users\\luca\\Laputa\\project\\alpha.md',
        title: 'Alpha project',
        isA: 'Project',
      }),
      filename: undefined,
    } as unknown as ReturnType<typeof makeEntry>
    const backlink = makeEntry({
      path: '/Users/example/Ink/note/backlink.md',
      filename: 'backlink.md',
      title: 'Backlink',
      outgoingLinks: ['project/alpha'],
    })

    const groups = buildRelationshipGroups(staleEntity, [staleEntity, backlink])

    expect(groups.find((group) => group.label === 'Backlinks')?.entries).toEqual([backlink])
  })

  it('allows the same note to appear in multiple relationship groups', () => {
    const parent = makeEntry({
      path: '/vault/parent.md',
      filename: 'parent.md',
      title: 'Parent',
      isA: 'Project',
      relationships: { 'Related to': ['[[shared-note]]'] },
    })
    const shared = makeEntry({
      path: '/vault/shared-note.md',
      filename: 'shared-note.md',
      title: 'Shared Note',
      isA: 'Note',
      relatedTo: ['[[parent]]'],
    })

    const groups = buildRelationshipGroups(parent, [parent, shared])

    expect(groups.find((group) => group.label === 'Related to')?.entries).toEqual([shared])
    expect(groups.find((group) => group.label === 'Referenced by')?.entries).toEqual([shared])
  })

  it('normalizes canonical inverse relationship keys without duplicating raw inverse groups', () => {
    const parent = makeEntry({
      path: '/vault/parent.md',
      filename: 'parent.md',
      title: 'Parent',
      isA: 'Project',
    })
    const child = makeEntry({
      path: '/vault/child.md',
      filename: 'child.md',
      title: 'Child',
      isA: 'Note',
      belongsTo: ['[[parent]]'],
      relationships: {
        belongs_to: ['[[parent]]'],
      },
    })
    const related = makeEntry({
      path: '/vault/related.md',
      filename: 'related.md',
      title: 'Related',
      isA: 'Note',
      relatedTo: ['[[parent]]'],
      relationships: {
        related_to: ['[[parent]]'],
      },
    })

    const groups = buildRelationshipGroups(parent, [parent, child, related])

    expect(groups.find((group) => group.label === 'Children')?.entries).toEqual([child])
    expect(groups.find((group) => group.label === 'Referenced by')?.entries).toEqual([related])
    expect(groups.find((group) => group.label === '← belongs_to')).toBeUndefined()
    expect(groups.find((group) => group.label === '← related_to')).toBeUndefined()
  })

  it('includes all inverse relationship groups for non-core relationship keys', () => {
    const parent = makeEntry({
      path: '/vault/parent.md',
      filename: 'parent.md',
      title: 'Parent',
      isA: 'Project',
    })
    const topicDocument = makeEntry({
      path: '/vault/topic-note.md',
      filename: 'topic-note.md',
      title: 'Topic Note',
      isA: 'Note',
      relationships: { Topics: ['[[parent]]'] },
    })
    const mentorDocument = makeEntry({
      path: '/vault/mentor-note.md',
      filename: 'mentor-note.md',
      title: 'Mentor Note',
      isA: 'Note',
      relationships: { Mentors: ['[[parent]]'] },
    })
    const hostEvent = makeEntry({
      path: '/vault/host-event.md',
      filename: 'host-event.md',
      title: 'Host Event',
      isA: 'Event',
      relationships: { Hosts: ['[[parent]]'] },
    })

    const groups = buildRelationshipGroups(parent, [parent, topicDocument, mentorDocument, hostEvent])

    expect(groups.find((group) => group.label === '← Topics')?.entries).toEqual([topicDocument])
    expect(groups.find((group) => group.label === '← Mentors')?.entries).toEqual([mentorDocument])
    expect(groups.find((group) => group.label === '← Hosts')?.entries).toEqual([hostEvent])
  })

  it('does not treat path-qualified refs for a different note as reverse matches', () => {
    const parent = makeEntry({
      path: '/vault/projects/alpha.md',
      filename: 'alpha.md',
      title: 'Alpha',
      isA: 'Project',
    })
    const archiveAlpha = makeEntry({
      path: '/vault/archive/alpha.md',
      filename: 'alpha.md',
      title: 'Alpha Archive',
      isA: 'Project',
    })
    const unrelatedChild = makeEntry({
      path: '/vault/notes/child.md',
      filename: 'child.md',
      title: 'Child Note',
      isA: 'Note',
      belongsTo: ['[[archive/alpha]]'],
    })
    const unrelatedEvent = makeEntry({
      path: '/vault/events/event.md',
      filename: 'event.md',
      title: 'Review',
      isA: 'Event',
      relatedTo: ['[[archive/alpha]]'],
    })

    const groups = buildRelationshipGroups(parent, [parent, archiveAlpha, unrelatedChild, unrelatedEvent])

    expect(groups).toEqual([])
  })
})

describe('workspace-independent backlink resolution', () => {
  it.each(['/documents/Research', 'C:\\Users\\writer\\Research'])('distinguishes nested same-name notes under %s', (root) => {
    const intended = makeEntry({ path: `${root}/projects/topic.md`, filename: 'topic.md', title: 'Project topic' })
    const other = makeEntry({ path: `${root}/archive/topic.md`, filename: 'topic.md', title: 'Archived topic' })
    const source = makeEntry({ path: `${root}/source.md`, outgoingLinks: ['projects/topic'] })
    const entries = [other, intended, source]
    expect(buildRelationshipGroups(intended, entries).find(g => g.label === 'Backlinks')?.entries).toEqual([source])
    expect(buildRelationshipGroups(other, entries).find(g => g.label === 'Backlinks')).toBeUndefined()
  })
})
