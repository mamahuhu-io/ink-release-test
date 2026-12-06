import path from 'node:path'
import * as documents from './documents.js'
import * as guidance from './agent-instructions.js'
import * as scopes from './tool-scope.js'

function assertCurrentArguments(args) {
  for (const retired of ['vaultPath', 'type', 'is_a']) {
    if (Object.hasOwn(args, retired)) throw new Error(`Unsupported argument: ${retired}`)
  }
}

function documentMetadata(document, location) {
  return Object.assign({}, document, {
    documentRootPath: location.documentRootPath,
    documentRootLabel: path.basename(location.documentRootPath),
  })
}

function documentContent(args) {
  if (typeof args.content !== 'string') throw new Error('content must be a string')
  return args.content
}

function initialContent(args) {
  if (typeof args.content === 'string') return args.content
  const title = typeof args.title === 'string' ? args.title : path.basename(args.path, '.md')
  return `# ${title}\n`
}

function createReadOperations(scope) {
  async function readDocument(args = {}) {
    assertCurrentArguments(args)
    const location = await scope.read(args)
    const document = await documents.getDocument(location.directoryPath, location.absolutePath)
    return documentMetadata(document, location)
  }

  async function documentContext(args = {}) {
    assertCurrentArguments(args)
    const roots = args.documentRootPath
      ? [await scope.read({ path: args.documentRootPath, documentRootPath: args.documentRootPath })]
      : scope.roots.map(root => ({ documentRootPath: root.path, exactFile: root.kind === 'file' }))
    const contexts = await Promise.all(roots.map(async root => {
      if (!root.exactFile) return guidance.documentContextWithInstructions(root.documentRootPath)
      const document = await readDocument({ path: root.documentRootPath })
      return { documentRootPath: root.documentRootPath, documentCount: 1, folders: [], recentDocuments: [document], agentInstructions: null }
    }))
    return contexts.length === 1 ? contexts[0] : { documentRoots: contexts }
  }

  async function searchDocuments(args = {}) {
    const limit = Number.isInteger(args.limit) && args.limit > 0 ? args.limit : 10
    const matches = new Map()
    for (const root of scope.roots) {
      const results = root.kind === 'directory'
        ? await documents.searchDocuments(root.path, args.query, limit)
        : await documents.searchDocumentFile(root.path, args.query)
      for (const result of results) {
        const absolutePath = root.kind === 'file' ? root.path : path.join(root.path, result.path)
        const location = await scope.read({ path: absolutePath })
        matches.set(location.absolutePath, documentMetadata(result, location))
      }
      if (matches.size >= limit) break
    }
    return [...matches.values()].slice(0, limit)
  }

  return { readDocument, documentContext, searchDocuments }
}

function createWriteOperations(scope, emitUiAction) {
  async function writeDocument(operation, args, content) {
    assertCurrentArguments(args)
    const location = await scope.write(args)
    const document = await operation(location.directoryPath, location.absolutePath, content, { expectedMtime: args.expectedMtime })
    emitUiAction('document_files_changed', { path: document.absolutePath })
    return documentMetadata(document, location)
  }

  async function createDocument(args = {}) {
    const document = await writeDocument(documents.createDocument, args, initialContent(args))
    emitUiAction('open_document_tab', { path: document.absolutePath })
    return document
  }

  return {
    createDocument,
    updateDocument: (args = {}) => writeDocument(documents.updateDocument, args, documentContent(args)),
    appendToDocument: (args = {}) => writeDocument(documents.appendToDocument, args, documentContent(args)),
  }
}

function createUiOperations(scope, emitUiAction) {
  async function openDocument(args, action) {
    assertCurrentArguments(args)
    const location = await scope.read(args)
    emitUiAction('document_files_changed', { path: location.absolutePath })
    emitUiAction(action, { path: location.absolutePath })
    return { targetPath: location.absolutePath }
  }

  async function refreshDocuments(args = {}) {
    assertCurrentArguments(args)
    if (args.path) {
      const location = await scope.read(args)
      emitUiAction('document_files_changed', { path: location.absolutePath })
      return
    }
    for (const root of scope.roots) emitUiAction('document_files_changed', { path: root.path })
  }

  async function highlightEditor(args = {}) {
    const target = args.path ? (await scope.read(args)).absolutePath : undefined
    emitUiAction('highlight', { element: args.element, path: target })
  }

  return {
    openDocumentAsTab: args => openDocument(args, 'open_document_tab'),
    openDocumentInEditor: args => openDocument(args, 'open_document'),
    refreshDocuments,
    highlightEditor,
  }
}

function createLifecycleOperations(scope, options, emitUiAction) {
  async function registerFolder(args = {}) {
    if (!options.registerFolder) throw new Error('Folder registration is unavailable')
    const location = await scope.read({ path: args.path })
    const entry = await options.registerFolder(Object.assign({}, args, { path: location.absolutePath }))
    emitUiAction('recent_folders_changed', { path: entry.path, registrationType: 'attach' })
    return entry
  }

  async function cloneRepository(args = {}) {
    if (!options.cloneRepository) throw new Error('Repository cloning is unavailable')
    const location = await scope.write({ path: args.destinationPath })
    const entry = await options.cloneRepository(Object.assign({}, args, { destinationPath: location.absolutePath }))
    emitUiAction('recent_folders_changed', { path: entry.path, registrationType: 'clone' })
    return entry
  }

  return { registerFolder, cloneRepository }
}

export function createMcpToolService(options = {}) {
  const input = options.resolveToolScope ? options.resolveToolScope() : scopes.toolScopeFromEnvironment()
  const scope = scopes.createDocumentToolScope(input)
  const emitUiAction = options.emitUiAction || (() => {})
  return Object.assign({
    activeDocumentRoots: () => scope.roots.map(root => root.path),
    listDocumentRoots: () => ({ documentRoots: scope.roots.map(root => ({ path: root.path, kind: root.kind, label: path.basename(root.path) })) }),
  }, createReadOperations(scope), createWriteOperations(scope, emitUiAction),
  createUiOperations(scope, emitUiAction), createLifecycleOperations(scope, options, emitUiAction))
}
