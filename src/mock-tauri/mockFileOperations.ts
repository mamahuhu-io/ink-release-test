interface MockWorkspaceMove {
  source_document_root_path: string
  destination_document_root_path: string
  old_path: string
  replacement_target?: string | null
}

import { MOCK_CONTENT } from './mock-content'
import { MOCK_ENTRIES } from './mock-entries'

export function syncWindowContent(): void {
  if (typeof window !== 'undefined') {
    window.__mockContent = MOCK_CONTENT
  }
}

type MockContentPath = { path: string }
type MockContentWrite = MockContentPath & { content: string }

function readMockContent({ path }: MockContentPath): string {
  const content = Reflect.get(MOCK_CONTENT, path)
  return typeof content === 'string' ? content : ''
}

export function writeMockContent({ path, content }: MockContentWrite): void {
  Reflect.set(MOCK_CONTENT, path, content)
}

function deleteMockContent({ path }: MockContentPath): void {
  Reflect.deleteProperty(MOCK_CONTENT, path)
}

function relativePathStem({ path, documentRootPath }: { path: string; documentRootPath: string }) {
  const prefix = documentRootPath.endsWith('/') ? documentRootPath : `${documentRootPath}/`
  if (path.startsWith(prefix)) return path.slice(prefix.length).replace(/\.md$/, '')
  return (path.split('/').pop() ?? path).replace(/\.md$/, '')
}

function canonicalRenameTargets({ oldTitle, oldPathStem }: { oldTitle: string; oldPathStem: string }) {
  const oldFilenameStem = oldPathStem.split('/').pop() ?? oldPathStem
  return [...new Set([oldTitle, oldPathStem, oldFilenameStem].filter(Boolean))]
}

function slugifyMockTitle({ title }: { title: string }) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

function buildRenamedMockPath({ oldPath, newTitle }: { oldPath: string; newTitle: string }) {
  const parentDir = oldPath.replace(/\/[^/]+$/, '')
  return `${parentDir}/${slugifyMockTitle({ title: newTitle })}.md`
}

function replaceMockTitleFrontmatter({ content, newTitle }: { content: string; newTitle: string }) {
  return /^title:\s*/m.test(content)
    ? content.replace(/^title:\s*.*$/m, `title: ${newTitle}`)
    : content
}

function replaceRenamedWikilinks({ content, oldTargets, newPathStem }: {
  content: string
  oldTargets: string[]
  newPathStem: string
}) {
  if (oldTargets.length === 0) return content
  const targets = new Set(oldTargets)
  let rewritten = ''
  let cursor = 0

  while (cursor < content.length) {
    const start = content.indexOf('[[', cursor)
    if (start === -1) break

    const end = content.indexOf(']]', start + 2)
    if (end === -1) break

    rewritten += content.slice(cursor, start)
    rewritten += renamedWikilinkToken({
      newPathStem,
      targets,
      token: content.slice(start, end + 2),
    })
    cursor = end + 2
  }

  return rewritten + content.slice(cursor)
}

function renamedWikilinkToken({ newPathStem, targets, token }: {
  newPathStem: string
  targets: Set<string>
  token: string
}) {
  const body = token.slice(2, -2)
  const pipeIndex = body.indexOf('|')
  const target = pipeIndex === -1 ? body : body.slice(0, pipeIndex)
  if (!targets.has(target)) return token

  const pipe = pipeIndex === -1 ? '' : body.slice(pipeIndex)
  return `[[${newPathStem}${pipe}]]`
}

function updateMockRenameReferences({ newPath, newPathStem, oldTargets }: {
  newPath: string
  newPathStem: string
  oldTargets: string[]
}) {
  let updatedFiles = 0
  for (const [path, content] of Object.entries(MOCK_CONTENT)) {
    if (path === newPath) continue
    const replaced = replaceRenamedWikilinks({ content, oldTargets, newPathStem })
    if (replaced === content) continue
    writeMockContent({ path, content: replaced })
    updatedFiles += 1
  }
  return updatedFiles
}

export function handleRenameDocument(args: { document_root_path: string; old_path: string; new_title: string; old_title?: string | null }) {
  const oldEntry = MOCK_ENTRIES.find(e => e.path === args.old_path)
  const oldTitle = args.old_title ?? oldEntry?.title ?? ''
  const oldContent = readMockContent({ path: args.old_path })
  const newPath = buildRenamedMockPath({ oldPath: args.old_path, newTitle: args.new_title })
  const oldPathStem = relativePathStem({ path: args.old_path, documentRootPath: args.document_root_path })
  const newPathStem = relativePathStem({ path: newPath, documentRootPath: args.document_root_path })

  if (oldTitle === args.new_title && newPath === args.old_path) {
    return { new_path: args.old_path, updated_files: 0, failed_updates: 0 }
  }

  const newContent = replaceMockTitleFrontmatter({ content: oldContent, newTitle: args.new_title })
  deleteMockContent({ path: args.old_path })
  writeMockContent({ path: newPath, content: newContent })
  const oldTargets = canonicalRenameTargets({ oldTitle, oldPathStem })
  const updatedFiles = updateMockRenameReferences({ newPath, newPathStem, oldTargets })

  syncWindowContent()
  return { new_path: newPath, updated_files: updatedFiles, failed_updates: 0 }
}

export function handleRenameDocumentFilename(args: {
  document_root_path: string
  old_path: string
  new_filename_stem: string
}) {
  const oldEntry = MOCK_ENTRIES.find(e => e.path === args.old_path)
  const oldContent = readMockContent({ path: args.old_path })
  const oldTitle = oldEntry?.title ?? ''
  const normalizedStem = args.new_filename_stem.trim().replace(/\.md$/, '')
  const oldFilename = args.old_path.split('/').pop() ?? ''
  const newFilename = `${normalizedStem}.md`

  if (!normalizedStem) {
    throw new Error('Invalid filename')
  }
  if (oldFilename === newFilename) {
    return { new_path: args.old_path, updated_files: 0, failed_updates: 0 }
  }

  const parentDir = args.old_path.replace(/\/[^/]+$/, '')
  const newPath = `${parentDir}/${newFilename}`
  if (Object.hasOwn(MOCK_CONTENT, newPath)) {
    throw new Error('A file with that name already exists')
  }

  deleteMockContent({ path: args.old_path })
  writeMockContent({ path: newPath, content: oldContent })

  const oldPathStem = relativePathStem({ path: args.old_path, documentRootPath: args.document_root_path })
  const newPathStem = relativePathStem({ path: newPath, documentRootPath: args.document_root_path })
  const oldTargets = canonicalRenameTargets({ oldTitle, oldPathStem })
  const updatedFiles = updateMockRenameReferences({ newPath, newPathStem, oldTargets })

  syncWindowContent()
  return { new_path: newPath, updated_files: updatedFiles, failed_updates: 0 }
}

function canMoveMockFile(oldPath: string, newPath: string): boolean {
  if (newPath === oldPath) return false
  if (Object.hasOwn(MOCK_CONTENT, newPath)) {
    throw new Error('A file with that name already exists')
  }
  return true
}

export function handleMoveDocumentToFolder(args: {
  document_root_path: string
  old_path: string
  folder_path: string
}) {
  const oldEntry = MOCK_ENTRIES.find(e => e.path === args.old_path)
  const oldContent = readMockContent({ path: args.old_path })
  const oldTitle = oldEntry?.title ?? ''
  const oldFilename = args.old_path.split('/').pop() ?? ''
  const normalizedFolderPath = args.folder_path.trim().replace(/^\/+|\/+$/g, '')

  if (!normalizedFolderPath) {
    throw new Error('Folder path cannot be empty')
  }

  const documentRoot = args.document_root_path.replace(/\/+$/, '')
  const newPath = `${documentRoot}/${normalizedFolderPath}/${oldFilename}`
  if (!canMoveMockFile(args.old_path, newPath)) {
    return { new_path: args.old_path, updated_files: 0, failed_updates: 0 }
  }

  deleteMockContent({ path: args.old_path })
  writeMockContent({ path: newPath, content: oldContent })

  const oldPathStem = relativePathStem({ path: args.old_path, documentRootPath: args.document_root_path })
  const newPathStem = relativePathStem({ path: newPath, documentRootPath: args.document_root_path })
  const oldTargets = canonicalRenameTargets({ oldTitle, oldPathStem })
  const updatedFiles = updateMockRenameReferences({ newPath, newPathStem, oldTargets })

  syncWindowContent()
  return { new_path: newPath, updated_files: updatedFiles, failed_updates: 0 }
}

function mockMoveDestination(oldPath: string, sourcePath: string, destinationPath: string) {
  const filename = oldPath.split('/').pop() ?? ''
  const source = sourcePath.replace(/\/+$/, '')
  const destination = destinationPath.replace(/\/+$/, '')
  const relative = oldPath.startsWith(`${source}/`) ? oldPath.slice(source.length + 1) : filename
  return `${destination}/${relative}`
}

export function handleMoveDocumentToRoot(args: MockWorkspaceMove) {
  const oldEntry = MOCK_ENTRIES.find(e => e.path === args.old_path)
  const oldContent = readMockContent({ path: args.old_path })
  const oldTitle = oldEntry?.title ?? ''
  const newPath = mockMoveDestination(args.old_path, args.source_document_root_path, args.destination_document_root_path)

  if (!canMoveMockFile(args.old_path, newPath)) {
    return { new_path: args.old_path, updated_files: 0, failed_updates: 0 }
  }

  deleteMockContent({ path: args.old_path })
  writeMockContent({ path: newPath, content: oldContent })

  const oldPathStem = relativePathStem({ path: args.old_path, documentRootPath: args.source_document_root_path })
  const newPathStem = args.replacement_target
    ?? relativePathStem({ path: newPath, documentRootPath: args.destination_document_root_path })
  const oldTargets = canonicalRenameTargets({ oldTitle, oldPathStem })
  const updatedFiles = updateMockRenameReferences({ newPath, newPathStem, oldTargets })

  syncWindowContent()
  return { new_path: newPath, updated_files: updatedFiles, failed_updates: 0 }
}
