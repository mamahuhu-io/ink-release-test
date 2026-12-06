import type { FileEntry } from '../types'
import type { DeepLinkDocumentRoot } from './deepLinks'

export type DocumentExpressionScalar = boolean | number | string | null

export type DocumentExpressionArrayValue = Array<boolean | number | string>

export type DocumentExpressionValue = HtmlExpressionValue | DocumentExpressionArrayValue | DocumentExpressionScalar

type DocumentExpressionReferenceKind = 'cell' | 'line' | 'property'

export type BodyLineNumber = number

export type DateFormatName = string

export type DisplayText = string

export type ExpressionFunctionName = string

export type ExpressionSource = string

export type HtmlText = string

export type LocaleTag = string

export type PropertyKey = string

export type PropertyPath = string[]

export type SourceCharacter = string

export type SourceOffset = number

export type TemplateSource = string

export interface LiteralExpression {
  type: 'literal'
  value: DocumentExpressionScalar
}

export interface ReferenceExpression {
  type: 'reference'
  explicitCurrent: boolean
  kind: DocumentExpressionReferenceKind
  path: PropertyPath
  raw: string
  target: string | null
}

export interface CallExpression {
  args: DocumentExpressionAst[]
  name: string
  type: 'call'
}

interface BinaryExpression {
  left: DocumentExpressionAst
  operator: '+'
  right: DocumentExpressionAst
  type: 'binary'
}

export type DocumentExpressionAst = BinaryExpression | CallExpression | LiteralExpression | ReferenceExpression

export interface TemplateExpression {
  ast: DocumentExpressionAst | null
  source: string
}

export type TemplatePart = string | TemplateExpression

export interface CompiledDocumentExpressionTemplate {
  parts: TemplatePart[]
}

export interface DocumentExpressionContext {
  contentsByPath: Map<string, string>
  currentContent: string
  entries: FileEntry[]
  locale?: string
  sourceEntry: FileEntry | null
  documentRootPath?: string
}

export interface RenderedDocumentExpressionTemplate {
  html: string
  unresolved: string[]
}

interface DocumentExpressionRenderCache {
  deepLinkDocumentRoots: DeepLinkDocumentRoot[] | null
}

export interface DocumentExpressionEvaluationContext extends DocumentExpressionContext {
  renderCache: DocumentExpressionRenderCache
}

export interface Token {
  type: 'comma' | 'dot' | 'identifier' | 'lparen' | 'number' | 'plus' | 'rparen' | 'string' | 'wikilink'
  value: string
}

export interface EvaluationResult {
  resolved: boolean
  value: DocumentExpressionValue
}

export interface HtmlExpressionValue {
  html: string
  type: 'html'
}

export interface ReferencedEntry {
  content: string
  entry: FileEntry | null
}

export interface EntryFallbackFieldResult {
  matched: boolean
  value: DocumentExpressionValue
}

export type DateStylePreset = 'short' | 'medium' | 'long'
