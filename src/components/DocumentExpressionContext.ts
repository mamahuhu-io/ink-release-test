import { createContext, createElement, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  getCachedDocumentContentEntry,
  hasResolvedCachedContent,
  prefetchDocumentContent,
  subscribeDocumentContentResolved,
} from '../hooks/documentContentCache'
import type { FileEntry } from '../types'
import {
  compileDocumentExpressionTemplate,
  renderDocumentExpressionTemplate,
  documentExpressionDependencySource,
  type CompiledDocumentExpressionTemplate,
} from '../utils/documentExpressions'
import { resolveExternalSheetDependencyEntries } from '../utils/sheetWorkbook'

interface DocumentExpressionContextValue {
  currentContent: string
  entries: FileEntry[]
  locale: string
  sourceEntry: FileEntry | null
  documentRootPath: string
}

interface DocumentExpressionProviderProps extends DocumentExpressionContextValue {
  children: ReactNode
}

interface ResolvedDocumentExpressionTemplate {
  html: string
  unresolved: string[]
}

const DocumentExpressionContext = createContext<DocumentExpressionContextValue | null>(null)
const EMPTY_DOCUMENT_EXPRESSION_CONTEXT: DocumentExpressionContextValue = {
  currentContent: '',
  entries: [],
  locale: 'en-US',
  sourceEntry: null,
  documentRootPath: '',
}

export function useDocumentExpressionContext(): DocumentExpressionContextValue {
  return useContext(DocumentExpressionContext) ?? EMPTY_DOCUMENT_EXPRESSION_CONTEXT
}

export function DocumentExpressionProvider({
  children,
  currentContent,
  entries,
  locale,
  sourceEntry,
  documentRootPath,
}: DocumentExpressionProviderProps) {
  const value = useMemo(() => ({
    currentContent,
    entries,
    locale,
    sourceEntry,
    documentRootPath,
  }), [currentContent, entries, locale, sourceEntry, documentRootPath])

  return createElement(DocumentExpressionContext.Provider, { value }, children)
}

function cachedContentForEntry(entry: FileEntry): string | null {
  const cached = getCachedDocumentContentEntry(entry.path)
  return hasResolvedCachedContent(cached) ? cached.value : null
}

function dependencyEntries({
  compiled,
  contentsByPath,
  context,
}: {
  compiled: CompiledDocumentExpressionTemplate
  contentsByPath: Map<string, string>
  context: DocumentExpressionContextValue
}): FileEntry[] {
  const dependencySource = documentExpressionDependencySource(compiled)
  if (dependencySource === '') return []

  return resolveExternalSheetDependencyEntries({
    content: dependencySource,
    contentsByPath,
    currentPath: context.sourceEntry?.path ?? '',
    entries: context.entries,
    sourceEntry: context.sourceEntry,
  })
}

function mergeCachedDependencyContents(entries: FileEntry[]): Record<string, string> {
  const cachedContents: Record<string, string> = {}
  for (const entry of entries) {
    const content = cachedContentForEntry(entry)
    if (content === null) {
      prefetchDocumentContent(entry, { parsedBlockPreload: false })
    } else {
      Reflect.set(cachedContents, entry.path, content)
    }
  }
  return cachedContents
}

function retainDependencyContents(
  paths: Set<string>,
  cached: Record<string, string>,
  current: Record<string, string>,
): Record<string, string> {
  const next: Record<string, string> = {}
  for (const path of paths) {
    const cachedContent = Reflect.get(cached, path) as string | undefined
    const currentContent = Reflect.get(current, path) as string | undefined
    if (cachedContent !== undefined) {
      Reflect.set(next, path, cachedContent)
    } else if (currentContent !== undefined) {
      Reflect.set(next, path, currentContent)
    }
  }
  return next
}

function sameContents(left: Record<string, string>, right: Record<string, string>): boolean {
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  return leftKeys.length === rightKeys.length
    && leftKeys.every((key) => Reflect.get(left, key) === Reflect.get(right, key))
}

function deferStateUpdate(update: () => void): void {
  queueMicrotask(update)
}

function useDocumentExpressionDependencyContents(
  compiled: CompiledDocumentExpressionTemplate,
  context: DocumentExpressionContextValue,
): Map<string, string> {
  const [contents, setContents] = useState<Record<string, string>>({})
  const contentsByPath = useMemo(() => new Map(Object.entries(contents)), [contents])
  const entries = useMemo(() => dependencyEntries({ compiled, contentsByPath, context }), [compiled, contentsByPath, context])
  const pathKey = useMemo(() => entries.map((entry) => entry.path).sort().join('\n'), [entries])

  useEffect(() => {
    let subscribed = true
    const paths = new Set(pathKey === '' ? [] : pathKey.split('\n'))
    const cached = mergeCachedDependencyContents(entries)
    deferStateUpdate(() => {
      if (!subscribed) return
      setContents((current) => {
        const next = retainDependencyContents(paths, cached, current)
        return sameContents(current, next) ? current : next
      })
    })

    const unsubscribe = subscribeDocumentContentResolved((event) => {
      if (!paths.has(event.path)) return
      setContents((current) => (
        current[event.path] === event.content ? current : { ...current, [event.path]: event.content }
      ))
    })
    return () => {
      subscribed = false
      unsubscribe()
    }
  }, [entries, pathKey])

  return contentsByPath
}

export function useResolvedDocumentExpressionTemplate(source: string): ResolvedDocumentExpressionTemplate {
  const expressionContext = useDocumentExpressionContext()
  const compiled = useMemo(() => compileDocumentExpressionTemplate(source), [source])
  const contentsByPath = useDocumentExpressionDependencyContents(compiled, expressionContext)

  return useMemo(() => renderDocumentExpressionTemplate({
    compiled,
    context: {
      contentsByPath,
      ...expressionContext,
    },
  }), [compiled, contentsByPath, expressionContext])
}
