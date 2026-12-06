import { translate, type AppLocale } from '../lib/i18n'

import type { FileEntry } from '../types'
import { slugifyDocumentStem as slugify } from '../utils/documentSlug'

import { findByCollidingFilePath, joinDocumentRootPath, filePathFilename } from '../utils/filePathIdentity'

import { labelFromWorkspacePath, workspaceIdentityFromDocumentRoot } from '../utils/workspaces'
import type { DocumentRoot } from '../models/documentRoots'

import type { WikilinkCreationDestination } from '../utils/wikilinkCreation'
import { buildNewEntry } from './documentCreationContent'
import { buildDocumentContent } from './documentCreationContent'

export function workspaceForDocumentRootPath(
  documentRootPath: string,
  documentRoots: readonly DocumentRoot[] = [],
) {
  const configuredDocumentRoot = documentRoots.find((documentRoot) => documentRoot.path === documentRootPath)
  return workspaceIdentityFromDocumentRoot(
    configuredDocumentRoot ?? {
      label: labelFromWorkspacePath(documentRootPath),
      path: documentRootPath,
      available: true,
    },
  )
}

export function resolveCreationDocumentRootPath(
  documentRootPath: string,
  preferredCreationRootPath?: string | null,
  documentRoots: readonly DocumentRoot[] = [],
): string {
  if (!preferredCreationRootPath) return documentRootPath
  const defaultDocumentRoot = documentRoots.find((documentRoot) => documentRoot.path === preferredCreationRootPath)
  if (!defaultDocumentRoot) return preferredCreationRootPath
  return defaultDocumentRoot.available === false ? documentRootPath : defaultDocumentRoot.path
}

export interface NewDocumentParams {
  locale?: AppLocale
  destination?: WikilinkCreationDestination
  title: string
  documentRootPath: string
  preferredCreationRootPath?: string | null
  documentRoots?: readonly DocumentRoot[]
}

export function resolveNewDocument(options: NewDocumentParams): {
  entry: FileEntry
  content: string
} {
  const { destination, title, documentRootPath, preferredCreationRootPath, documentRoots = [] } = options
  const creationDocumentRootPath = destination?.documentRootPath
    ?? resolveCreationDocumentRootPath(documentRootPath, preferredCreationRootPath, documentRoots)
  const slug = slugify(title)
  const relativePath = destination?.relativePath ?? `${slug}.md`
  const entry = {
    ...buildNewEntry({
      path: joinDocumentRootPath(creationDocumentRootPath, relativePath),
      slug,
      title,
    }),
    workspace: workspaceForDocumentRootPath(creationDocumentRootPath, documentRoots),
  }
  return {
    entry,
    content: buildDocumentContent({
      title,
    }),
  }
}

export type ResolvedEntry = { entry: FileEntry; content: string }

interface BlockedCreationPlan {
  status: 'blocked'
  message: string
}

interface ReadyCreationPlan {
  status: 'create'
  resolved: ResolvedEntry
}

export type DocumentCreationPlan = BlockedCreationPlan | ReadyCreationPlan

function findPathCollision(entries: FileEntry[], path: string): FileEntry | undefined {
  return findByCollidingFilePath(entries, path)
}

export function buildCreationCollisionMessage({
  locale = 'en',
  title,
  path,
}: {
  locale?: AppLocale
  title: string
  path: string
}): string {
  const filename = filePathFilename(path)
  return translate(locale, 'document.create.collision', { title, filename })
}

export function planNewDocumentCreation(options: NewDocumentParams & { entries: FileEntry[] }): DocumentCreationPlan {
  const { preferredCreationRootPath, destination, entries, title, documentRootPath, documentRoots } = options
  const resolved = resolveNewDocument({
    destination,
    title,
    documentRootPath,
    preferredCreationRootPath,
    documentRoots,
  })
  const collision = findPathCollision(entries, resolved.entry.path)
  if (collision) {
    return {
      status: 'blocked',
      message: buildCreationCollisionMessage({
        locale: options.locale,
        title,
        path: resolved.entry.path,
      }),
    }
  }
  return { status: 'create', resolved }
}
