import type { DocumentRootPath, FilePath } from './filePathIdentity'
import { isTauri } from '../mock-tauri/index'
import {
  attachmentAssetUrlFromPath,
  filesystemPathFromAssetUrl,
  isDocumentRootAssetUrl,
  isPortableAttachmentPath,
  isTauriAssetUrl,
  portableAttachmentPathFromAnyAssetUrl,
  portableAttachmentPathFromDocumentRootAssetUrl,
  attachmentAssetUrlInDocumentRoot,
} from './attachmentPaths'
import { advanceMarkdownFence, type MarkdownFence } from './markdownFences'

type Markdown = string
type AbsolutePath = string
type MarkdownImageUrl = string

const URL_SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:/
const WINDOWS_DRIVE_PATH_PATTERN = /^[A-Za-z]:[\\/]/
const BACKSLASH_CODE = 92
const MARKDOWN_IMAGE_URL_FORBIDDEN_CHARS = ['\t', '\n', '\r', '"']
const IMAGE_FILE_EXTENSION_PATTERN = /\.(?:avif|bmp|gif|jpe?g|png|svg|webp|tiff?)$/iu
const WIKILINK_IMAGE_EMBED_PATTERN = /!\[\[([^\]\n]+)\]\]/g

interface MarkdownImageToken {
  alt: string
  end: number
  start: number
  title: string
  url: MarkdownImageUrl
}

interface MarkdownImageDestination {
  title: string
  url: MarkdownImageUrl
}

interface ImageUrlContext {
  documentRootPath: DocumentRootPath
  filePath?: FilePath
}

interface ImageUrlRequest extends ImageUrlContext {
  url: MarkdownImageUrl
}

interface DocumentRelativePathRequest {
  filePath: FilePath
  relativeUrl: MarkdownImageUrl
}

interface DocumentDirectoryRelativePathRequest {
  filePath: FilePath
  absolutePath: AbsolutePath
}

interface MarkdownDestinationRequest {
  destination: string
}

interface MarkdownDestinationScanState {
  inTitle: boolean
  parenthesisDepth: number
}

interface WikilinkImageEmbed {
  alt: string
  url: MarkdownImageUrl
}

interface WikilinkImageRequest {
  target: string
}

interface UrlOnlyRequest {
  url: MarkdownImageUrl
}

interface PathOnlyRequest {
  path: AbsolutePath
}

interface DocumentPathRequest {
  filePath: FilePath
}

interface PathSegmentComparisonRequest {
  left: string
  right: string
  caseInsensitive: boolean
}

function rewriteMarkdownImages(
  markdown: Markdown,
  transformUrl: (url: MarkdownImageUrl) => MarkdownImageUrl | null,
): Markdown {
  let rewritten = ''
  let cursor = 0

  while (cursor < markdown.length) {
    const image = nextMarkdownImage(markdown, cursor)
    if (!image) break

    rewritten += markdown.slice(cursor, image.start)
    const nextUrl = transformUrl(image.url)
    rewritten += nextUrl
      ? `![${image.alt}](${nextUrl}${image.title})`
      : markdown.slice(image.start, image.end)
    cursor = image.end
  }

  return rewritten + markdown.slice(cursor)
}

function trailingBackslashCount(markdown: Markdown, index: number): number {
  let cursor = index

  while (cursor > 0) {
    if (markdown.charCodeAt(cursor - 1) !== BACKSLASH_CODE) break
    cursor -= 1
  }

  return index - cursor
}

function isEscaped(markdown: Markdown, index: number): boolean {
  return trailingBackslashCount(markdown, index) % 2 === 1
}

function isTitleQuoteStart(markdown: Markdown, index: number, destinationStart: number): boolean {
  const previous = markdown[index - 1]
  if (previous !== ' ' && previous !== '\t') return false

  return markdown.slice(destinationStart, index).trim().length > 0
}

function handleTitleScanCharacter(state: MarkdownDestinationScanState, char: string): boolean {
  if (!state.inTitle) return false
  if (char === '"') state.inTitle = false
  return true
}

function handleParenthesisScanCharacter(state: MarkdownDestinationScanState, char: string): boolean {
  if (char === '(') {
    state.parenthesisDepth += 1
    return false
  }

  if (char !== ')') return false
  if (state.parenthesisDepth === 0) return true
  state.parenthesisDepth -= 1
  return false
}

function isDestinationClosingParenthesis(
  markdown: Markdown,
  cursor: number,
  destinationStart: number,
  state: MarkdownDestinationScanState,
): boolean {
  const char = markdown.charAt(cursor)
  if (isEscaped(markdown, cursor)) return false
  if (handleTitleScanCharacter(state, char)) return false

  if (char === '"' && isTitleQuoteStart(markdown, cursor, destinationStart)) {
    state.inTitle = true
    return false
  }

  return handleParenthesisScanCharacter(state, char)
}

function markdownImageDestinationEnd(markdown: Markdown, destinationStart: number): number | null {
  const state = {
    inTitle: false,
    parenthesisDepth: 0,
  }

  for (let cursor = destinationStart; cursor < markdown.length; cursor += 1) {
    if (isDestinationClosingParenthesis(markdown, cursor, destinationStart, state)) return cursor
  }

  return null
}

function nextMarkdownImage(markdown: Markdown, startIndex: number): MarkdownImageToken | null {
  const start = markdown.indexOf('![', startIndex)
  if (start === -1) return null

  const altEnd = markdown.indexOf('](', start + 2)
  if (altEnd === -1) return nextMarkdownImage(markdown, start + 2)

  const destinationStart = altEnd + 2
  const destinationEnd = markdownImageDestinationEnd(markdown, destinationStart)
  if (destinationEnd === null) return nextMarkdownImage(markdown, start + 2)

  const destinationText = markdown.slice(destinationStart, destinationEnd)
  const destination = parseMarkdownImageDestination({
    destination: destinationText,
  })
  if (!destination) return nextMarkdownImage(markdown, start + 2)
  const alt = markdown.slice(start + 2, altEnd)
  const end = destinationEnd + 1

  return {
    alt,
    end,
    start,
    title: destination.title,
    url: destination.url,
  }
}

function parseMarkdownImageDestination(request: MarkdownDestinationRequest): MarkdownImageDestination | null {
  const { destination } = request
  const titleStart = destination.indexOf(' "')
  const rawUrl = titleStart === -1 ? destination : destination.slice(0, titleStart)
  const url = unwrapAngleBracketDestination(rawUrl)
  const title = titleStart === -1 ? '' : destination.slice(titleStart)
  if (url.length === 0) return null
  if (MARKDOWN_IMAGE_URL_FORBIDDEN_CHARS.some(char => url.includes(char))) return null
  if (title && !title.endsWith('"')) return null
  return { title, url }
}

function unwrapAngleBracketDestination(url: MarkdownImageUrl): MarkdownImageUrl {
  return url.startsWith('<') && url.endsWith('>') ? url.slice(1, -1) : url
}

function wikilinkImagePath(request: WikilinkImageRequest): string {
  const pipeIndex = request.target.indexOf('|')
  return (pipeIndex === -1 ? request.target : request.target.slice(0, pipeIndex)).trim()
}

function wikilinkImageDisplay(request: WikilinkImageRequest): string {
  const pipeIndex = request.target.indexOf('|')
  return pipeIndex === -1 ? '' : request.target.slice(pipeIndex + 1).trim()
}

function imageAltFromPath(path: string): string {
  const decodedPath = decodePathUrl({ url: path })
  return decodedPath.split(/[\\/]/u).filter(Boolean).at(-1) ?? decodedPath
}

function isExplicitWikilinkImagePath(path: string): boolean {
  if (hasUrlScheme({ url: path })) return true
  if (isFilesystemAbsolutePath({ path })) return true
  return path.startsWith('.')
}

function portableWikilinkImageUrl(path: string): MarkdownImageUrl {
  if (isExplicitWikilinkImagePath(path)) return path
  return path.includes('/') || path.includes('\\') ? path : `attachments/${path}`
}

function parseWikilinkImageEmbed(request: WikilinkImageRequest): WikilinkImageEmbed | null {
  const path = wikilinkImagePath(request)
  if (!IMAGE_FILE_EXTENSION_PATTERN.test(path)) return null

  const display = wikilinkImageDisplay(request)
  return {
    alt: display || imageAltFromPath(path),
    url: portableWikilinkImageUrl(path),
  }
}

function rewriteWikilinkImageEmbeds(
  markdown: Markdown,
  transformUrl: (url: MarkdownImageUrl) => MarkdownImageUrl | null,
): Markdown {
  return markdown.replace(WIKILINK_IMAGE_EMBED_PATTERN, (match, target: string) => {
    const image = parseWikilinkImageEmbed({ target })
    if (!image) return match

    const nextUrl = transformUrl(image.url)
    return nextUrl ? `![${image.alt}](${nextUrl})` : match
  })
}

function isFilesystemAbsolutePath(request: PathOnlyRequest): boolean {
  return request.path.startsWith('/')
    || WINDOWS_DRIVE_PATH_PATTERN.test(request.path)
    || request.path.startsWith('\\\\')
}

function hasRelativeOrRootPrefix(url: string): boolean {
  return /^(?:\.{1,2}\/|[/\\?#])/u.test(url)
}

function isBareImageUrl(request: UrlOnlyRequest): boolean {
  const { url } = request
  if (!url) return false
  if (hasRelativeOrRootPrefix(url)) return false
  if (hasUrlScheme({ url })) return false
  return !isFilesystemAbsolutePath({ path: url })
}

function usesWindowsSeparators(request: PathOnlyRequest): boolean {
  return WINDOWS_DRIVE_PATH_PATTERN.test(request.path) || request.path.startsWith('\\\\')
}

function decodePathUrl(request: UrlOnlyRequest): string {
  try {
    return decodeURI(request.url)
  } catch {
    return request.url
  }
}

function documentDirectoryPath(request: DocumentPathRequest): AbsolutePath {
  const { filePath } = request
  const index = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'))
  if (index === -1) return '.'
  if (index === 0) return filePath.charAt(0)
  return filePath.slice(0, index)
}

function pathSegments(request: PathOnlyRequest): string[] {
  const { path } = request
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/u, '')
  if (normalized === '') return path.startsWith('/') ? [''] : ['.']
  if (normalized === '/') return ['']
  return normalized.split('/')
}

const popPathSegment = (segments: string[]): void => {
  const last = segments.at(-1)
  if (!last || last === '' || /^[A-Za-z]:$/.test(last)) return
  if (last === '.') {
    segments[segments.length - 1] = '..'
    return
  }
  if (last === '..') {
    segments.push('..')
    return
  }
  segments.pop()
}

function appendRelativeSegment(segments: string[], segment: string): void {
  if (!segment || segment === '.') return
  if (segment === '..') {
    popPathSegment(segments)
    return
  }
  segments.push(segment)
}

function samePathSegment(request: PathSegmentComparisonRequest): boolean {
  const { left, right, caseInsensitive } = request
  return caseInsensitive ? left.toLowerCase() === right.toLowerCase() : left === right
}

function hasCommonSegmentAt(options: {
  leftSegments: string[]
  rightSegments: string[]
  index: number
  caseInsensitive: boolean
}): boolean {
  const { leftSegments, rightSegments, index, caseInsensitive } = options
  const left = leftSegments.at(index)
  const right = rightSegments.at(index)
  if (left === undefined || right === undefined) return false
  return samePathSegment({ left, right, caseInsensitive })
}

function relativePathFromDocumentDirectory(request: DocumentDirectoryRelativePathRequest): MarkdownImageUrl | null {
  const { filePath, absolutePath } = request
  const documentDir = documentDirectoryPath({ filePath })
  const documentSegments = pathSegments({ path: documentDir })
  const targetSegments = pathSegments({ path: absolutePath })
  const caseInsensitive = usesWindowsSeparators({ path: documentDir })
    || usesWindowsSeparators({ path: absolutePath })
  let common = 0

  while (hasCommonSegmentAt({
    leftSegments: documentSegments,
    rightSegments: targetSegments,
    index: common,
    caseInsensitive,
  })) {
    common += 1
  }

  if (common === 0) return null

  const upSegments = Array.from({ length: documentSegments.length - common }, () => '..')
  const downSegments = targetSegments.slice(common)
  const relative = [...upSegments, ...downSegments].join('/')
  if (!relative) return './'
  return upSegments.length === 0 ? `./${relative}` : relative
}

function resolvePortableAttachmentUrl(request: ImageUrlRequest): MarkdownImageUrl | null {
  const { url, documentRootPath } = request
  if (!isPortableAttachmentPath({ path: url })) return null
  const attachmentPath = decodePathUrl({ url })
  return resolveAssetUrl(() => attachmentAssetUrlInDocumentRoot({
    documentRootPath,
    attachmentPath,
  }))
}

function resolveLegacyAttachmentAssetUrl(request: ImageUrlRequest): MarkdownImageUrl | null {
  const { url, documentRootPath } = request
  if (!isTauriAssetUrl({ url })) return null
  if (isDocumentRootAssetUrl({ url, documentRootPath })) return null

  const attachmentPath = portableAttachmentPathFromAnyAssetUrl({ url })
  return attachmentPath ? resolveAssetUrl(() => attachmentAssetUrlInDocumentRoot({ documentRootPath, attachmentPath })) : null
}

function resolveAbsoluteFilesystemUrl(request: UrlOnlyRequest): MarkdownImageUrl | null {
  const { url } = request
  return isFilesystemAbsolutePath({ path: url })
    ? resolveAssetUrl(() => attachmentAssetUrlFromPath({ path: decodePathUrl({ url }) }))
    : null
}

function resolveDocumentRelativeUrl(request: ImageUrlRequest): MarkdownImageUrl | null {
  const { url, filePath } = request
  if (!filePath || hasUrlScheme({ url })) return null
  return resolveAssetUrl(() => attachmentAssetUrlFromPath({
    path: joinDocumentRelativePath({ filePath, relativeUrl: url }),
  }))
}

function resolveAssetUrl(resolve: () => MarkdownImageUrl): MarkdownImageUrl | null {
  try {
    return resolve()
  } catch (error) {
    console.warn('[image] Failed to prepare asset URL:', error)
    return null
  }
}

function resolveImageUrl(request: ImageUrlRequest): MarkdownImageUrl | null {
  return resolveLegacyAttachmentAssetUrl(request)
    ?? resolvePortableAttachmentUrl(request)
    ?? resolveAbsoluteFilesystemUrl({ url: request.url })
    ?? resolveDocumentRelativeUrl(request)
}

export function resolveImageUrls(
  markdown: Markdown,
  documentRootPath: DocumentRootPath,
  filePath?: FilePath,
): Markdown {
  if (!isTauri() || !documentRootPath) return markdown

  const transformUrl = (url: MarkdownImageUrl) => resolveImageUrl({ url, documentRootPath, filePath })
  return rewriteMarkdownImages(rewriteWikilinkImageEmbeds(markdown, transformUrl), transformUrl)
}

export function normalizeBareImageUrls(markdown: Markdown): Markdown {
  if (!markdown.includes('![')) return markdown

  let fence: MarkdownFence | null = null
  return markdown.split(/(\r?\n)/u).map(part => {
    if (part === '\n' || part === '\r\n') return part

    const nextFence = advanceMarkdownFence(part, fence)
    const isFenceBoundary = nextFence !== fence
    fence = nextFence
    if (isFenceBoundary || fence) return part

    return rewriteMarkdownImages(part, imageUrl => (
      isBareImageUrl({ url: imageUrl }) ? `./${imageUrl}` : null
    ))
  }).join('')
}

function portableCurrentAttachmentPath(request: ImageUrlRequest): MarkdownImageUrl | null {
  return portableAttachmentPathFromDocumentRootAssetUrl({
    url: request.url,
    documentRootPath: request.documentRootPath,
  })
}

function portableDocumentRootImagePath(request: ImageUrlRequest): MarkdownImageUrl | null {
  const { url, documentRootPath, filePath } = request
  if (!filePath || !isDocumentRootAssetUrl({ url, documentRootPath })) return null

  const absolutePath = filesystemPathFromAssetUrl({ url })
  return absolutePath ? relativePathFromDocumentDirectory({ filePath, absolutePath }) : null
}

function portableFallbackFilesystemPath(request: UrlOnlyRequest): MarkdownImageUrl | null {
  return filesystemPathFromAssetUrl({ url: request.url })
}

function portableImageUrl(request: ImageUrlRequest): MarkdownImageUrl | null {
  if (!isTauriAssetUrl({ url: request.url })) return null
  return portableCurrentAttachmentPath(request)
    ?? portableDocumentRootImagePath(request)
    ?? portableFallbackFilesystemPath({ url: request.url })
}

export function portableImageUrls(
  markdown: Markdown,
  documentRootPath: DocumentRootPath,
  filePath?: FilePath,
): Markdown {
  if (!documentRootPath) return markdown

  return rewriteMarkdownImages(markdown, url => portableImageUrl({ url, documentRootPath, filePath }))
}

function hasUrlScheme(request: UrlOnlyRequest): boolean {
  return URL_SCHEME_PATTERN.test(request.url)
}

function joinDocumentRelativePath(request: DocumentRelativePathRequest): AbsolutePath {
  const { filePath, relativeUrl } = request
  const documentDir = documentDirectoryPath({ filePath })
  const segments = pathSegments({ path: documentDir })
  const useBackslash = usesWindowsSeparators({ path: documentDir })

  for (const segment of decodePathUrl({ url: relativeUrl }).replace(/\\/g, '/').split('/')) {
    appendRelativeSegment(segments, segment)
  }

  const joined = segments.join('/') || '.'
  return useBackslash ? joined.replace(/\//g, '\\') : joined
}
