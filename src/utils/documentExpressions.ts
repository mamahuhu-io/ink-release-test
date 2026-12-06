import type { FileEntry } from '../types'

import { resolveSheetFrontmatterProperty } from './sheetFrontmatterProperties'
import { splitSheetDocument } from './sheetCsv'
import { cellAddressToIndexes } from './sheetMetadata'
import { buildWorkbook, sheetExternalFormulaContext, SHEET_INDEX } from './sheetWorkbook'
import { filePathsMatch } from './filePathIdentity'

import { resolveEntry, wikilinkTarget } from './wikilink'
import type { RenderedDocumentExpressionTemplate } from './fileExpressionTypes'
import type { Token } from './fileExpressionTypes'
import type { DocumentExpressionAst } from './fileExpressionTypes'
import type { LiteralExpression } from './fileExpressionTypes'
import type { ReferenceExpression } from './fileExpressionTypes'
import type { CallExpression } from './fileExpressionTypes'
import type { PropertyPath } from './fileExpressionTypes'
import type { ExpressionSource } from './fileExpressionTypes'
import { tokenizeExpression } from './fileExpressionTokenizer'
import type { TemplateSource } from './fileExpressionTypes'
import type { TemplateExpression } from './fileExpressionTypes'
import type { CompiledDocumentExpressionTemplate } from './fileExpressionTypes'
import type { TemplatePart } from './fileExpressionTypes'
import type { DocumentExpressionArrayValue } from './fileExpressionTypes'
import type { DocumentExpressionScalar } from './fileExpressionTypes'
import type { DocumentExpressionValue } from './fileExpressionTypes'
import type { PropertyKey } from './fileExpressionTypes'
import type { EntryFallbackFieldResult } from './fileExpressionTypes'
import { normalizedPropertyKey } from './fileExpressionValues'
import { matchingRecordValue } from './fileExpressionValues'
import type { DocumentExpressionContext } from './fileExpressionTypes'
import type { ReferencedEntry } from './fileExpressionTypes'
import type { EvaluationResult } from './fileExpressionTypes'
import { UNRESOLVED_RESULT } from './fileExpressionValues'
import type { BodyLineNumber } from './fileExpressionTypes'
import type { DocumentExpressionEvaluationContext } from './fileExpressionTypes'
import { valueText } from './fileExpressionValues'
import { evaluateFunction } from './fileExpressionValues'
import type { HtmlText } from './fileExpressionTypes'
import { escapeHtml } from './fileExpressionHtml'
import { isHtmlValue } from './fileExpressionValues'
export type { CompiledDocumentExpressionTemplate } from './fileExpressionTypes'
export type { DocumentExpressionContext } from './fileExpressionTypes'
export type { RenderedDocumentExpressionTemplate } from './fileExpressionTypes'

class RenderedTemplate implements RenderedDocumentExpressionTemplate {
  readonly html: string
  readonly unresolved: string[]

  constructor(sourceHtml: string, unresolved: string[]) {
    this.html = sourceHtml
    this.unresolved = unresolved
  }
}

const TEMPLATE_EXPRESSION_PATTERN = /\{\{([\s\S]*?)\}\}/g

const CELL_ADDRESS_PATTERN = /^[A-Za-z]+[1-9]\d*$/

class ExpressionParser {
  private index = 0
  private readonly tokens: Token[]

  constructor(tokens: Token[]) {
    this.tokens = tokens
  }

  parse(): DocumentExpressionAst | null {
    const expression = this.parseConcatenation()
    if (!expression || this.index !== this.tokens.length) return null
    return expression
  }

  private current(): Token | undefined {
    return this.tokens[this.index]
  }

  private consume(type: Token['type']): Token | null {
    const token = this.current()
    if (token?.type !== type) return null
    this.index += 1
    return token
  }

  private parseConcatenation(): DocumentExpressionAst | null {
    let expression = this.parsePrimary()
    if (!expression) return null

    while (this.consume('plus')) {
      const right = this.parsePrimary()
      if (!right) return null
      expression = { left: expression, operator: '+', right, type: 'binary' }
    }
    return expression
  }

  private parsePrimary(): DocumentExpressionAst | null {
    const token = this.current()
    if (!token) return null
    if (token.type === 'string') return this.parseString()
    if (token.type === 'number') return this.parseNumber()
    if (token.type === 'lparen') return this.parseGrouped()
    if (token.type === 'wikilink') return this.parseLinkedReference(token)
    if (token.type === 'identifier') return this.parseIdentifierExpression(token)
    return null
  }

  private parseString(): LiteralExpression | null {
    const token = this.consume('string')
    if (!token) return null
    return { type: 'literal', value: token.value }
  }

  private parseNumber(): LiteralExpression | null {
    const token = this.consume('number')
    if (!token) return null
    const value = Number(token.value)
    if (!Number.isFinite(value)) return null
    return { type: 'literal', value }
  }

  private parseGrouped(): DocumentExpressionAst | null {
    this.consume('lparen')
    const expression = this.parseConcatenation()
    if (!expression || !this.consume('rparen')) return null
    return expression
  }

  private parseLinkedReference(token: Token): ReferenceExpression | null {
    this.index += 1
    if (!this.consume('dot')) return null

    const next = this.current()
    if (next?.type === 'number') {
      this.index += 1
      return {
        explicitCurrent: false,
        kind: 'line',
        path: [next.value],
        raw: `${token.value}.${next.value}`,
        target: wikilinkTarget(token.value),
        type: 'reference',
      }
    }
    if (next?.type !== 'identifier') return null

    const path = this.parsePathSegments()
    if (path.length === 0) return null
    return {
      explicitCurrent: false,
      kind: CELL_ADDRESS_PATTERN.test(path[0] ?? '') ? 'cell' : 'property',
      path,
      raw: `${token.value}.${path.join('.')}`,
      target: wikilinkTarget(token.value),
      type: 'reference',
    }
  }

  private parseIdentifierExpression(token: Token): DocumentExpressionAst | null {
    if (this.tokens[this.index + 1]?.type === 'lparen') return this.parseCall(token.value)
    return this.parseCurrentReference()
  }

  private parseCall(name: string): CallExpression | null {
    this.index += 1
    this.consume('lparen')

    const args: DocumentExpressionAst[] = []
    if (this.consume('rparen')) return { args, name, type: 'call' }
    while (this.current()) {
      const expression = this.parseConcatenation()
      if (!expression) return null
      args.push(expression)
      if (this.consume('rparen')) return { args, name, type: 'call' }
      if (!this.consume('comma')) return null
    }
    return null
  }

  private parseCurrentReference(): ReferenceExpression | null {
    const path = this.parsePathSegments()
    if (path.length === 0) return null

    const explicitCurrent = path[0] === 'this'
    const normalizedPath = explicitCurrent ? path.slice(1) : path
    if (normalizedPath.length === 0) return null
    return {
      explicitCurrent,
      kind: 'property',
      path: normalizedPath,
      raw: path.join('.'),
      target: null,
      type: 'reference',
    }
  }

  private parsePathSegments(): PropertyPath {
    const path: PropertyPath = []
    const first = this.consume('identifier')
    if (!first) return path
    path.push(first.value)

    while (this.consume('dot')) {
      const segment = this.consume('identifier')
      if (!segment) return []
      path.push(segment.value)
    }
    return path
  }
}

function parseExpression(source: ExpressionSource): DocumentExpressionAst | null {
  const tokens = tokenizeExpression(source)
  return tokens ? new ExpressionParser(tokens).parse() : null
}

function expressionPart(source: TemplateSource): TemplateExpression {
  const trimmed = source.trim()
  return {
    ast: parseExpression(trimmed),
    source: trimmed,
  }
}

export function compileDocumentExpressionTemplate(source: TemplateSource): CompiledDocumentExpressionTemplate {
  const parts: TemplatePart[] = []
  let lastIndex = 0
  for (const match of source.matchAll(TEMPLATE_EXPRESSION_PATTERN)) {
    const index = match.index
    if (index > lastIndex) parts.push(source.slice(lastIndex, index))
    parts.push(expressionPart(match[1]))
    lastIndex = index + match[0].length
  }
  if (lastIndex < source.length) parts.push(source.slice(lastIndex))
  return { parts }
}

function isArrayPropertyItem(value: unknown): value is DocumentExpressionArrayValue[number] {
  return typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string'
}

function arrayPropertyValue(value: unknown[]): DocumentExpressionArrayValue | null {
  return value.every(isArrayPropertyItem) ? value : null
}

function scalarPropertyValue(value: unknown): DocumentExpressionScalar {
  if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') return value
  return null
}

function entryPropertyValue(value: unknown): DocumentExpressionValue {
  if (value === undefined) return null
  return Array.isArray(value) ? arrayPropertyValue(value) : scalarPropertyValue(value)
}

function entryFallbackFieldValue(entry: FileEntry, key: PropertyKey): EntryFallbackFieldResult {
  if (key === 'filename') return { matched: true, value: entry.filename }
  if (key === 'path') return { matched: true, value: entry.path }
  if (key === 'status') return { matched: true, value: entry.status }
  if (key === 'title') return { matched: true, value: entry.title }
  return { matched: false, value: null }
}

function entryFallbackProperty(entry: FileEntry | null, path: PropertyPath): DocumentExpressionValue {
  if (!entry || path.length !== 1) return null

  const key = normalizedPropertyKey(path[0] ?? '')
  const fallbackField = entryFallbackFieldValue(entry, key)
  if (fallbackField.matched) return fallbackField.value

  return matchingRecordValue(entry.relationships, path) ?? entryPropertyValue(matchingRecordValue(entry.properties, path))
}

function referencedEntry(reference: ReferenceExpression, context: DocumentExpressionContext): ReferencedEntry | null {
  if (reference.target === null) {
    return { content: context.currentContent, entry: context.sourceEntry }
  }

  const entry = resolveEntry(context.entries, reference.target, context.sourceEntry ?? undefined)
  if (!entry) return null
  if (context.sourceEntry && filePathsMatch(entry.path, context.sourceEntry.path)) {
    return { content: context.currentContent, entry }
  }

  const content = context.contentsByPath.get(entry.path)
  return content === undefined ? null : { content, entry }
}

function resolveReferencedTarget(target: string, context: DocumentExpressionContext): FileEntry | undefined {
  return resolveEntry(context.entries, target, context.sourceEntry ?? undefined)
}

function referencedPropertyEntry(reference: ReferenceExpression, context: DocumentExpressionContext): ReferencedEntry | null {
  if (reference.target === null) {
    return { content: context.currentContent, entry: context.sourceEntry }
  }

  const entry = resolveReferencedTarget(reference.target, context)
  if (!entry) return null
  if (context.sourceEntry && filePathsMatch(entry.path, context.sourceEntry.path)) {
    return { content: context.currentContent, entry }
  }

  return { content: context.contentsByPath.get(entry.path) ?? '', entry }
}

function resolveProperty(reference: ReferenceExpression, context: DocumentExpressionContext): EvaluationResult {
  const resolved = referencedPropertyEntry(reference, context)
  if (!resolved) return UNRESOLVED_RESULT

  const value = resolveSheetFrontmatterProperty(resolved.content, reference.path)
    ?? entryFallbackProperty(resolved.entry, reference.path)
  return value === null ? UNRESOLVED_RESULT : { resolved: true, value }
}

function bodyLine(content: TemplateSource, line: BodyLineNumber): string | null {
  return splitSheetDocument(content).body.split(/\r\n|\r|\n/)[line - 1] ?? null
}

function resolveLine(reference: ReferenceExpression, context: DocumentExpressionContext): EvaluationResult {
  const resolved = referencedEntry(reference, context)
  if (!resolved) return UNRESOLVED_RESULT

  const line = bodyLine(resolved.content, Number(reference.path[0] ?? 0))
  return line === null ? UNRESOLVED_RESULT : { resolved: true, value: line }
}

function referencedSheetPath(resolved: ReferencedEntry, context: DocumentExpressionContext): string | undefined {
  return resolved.entry?.path ?? context.sourceEntry?.path
}

function buildReferencedWorkbook(resolved: ReferencedEntry, context: DocumentExpressionContext) {
  const path = referencedSheetPath(resolved, context)
  return buildWorkbook(
    resolved.content,
    path ?? 'Ink',
    sheetExternalFormulaContext({
      contentsByPath: context.contentsByPath,
      currentPath: path ?? '',
      entries: context.entries,
      sourceEntry: resolved.entry,
    }),
  )
}

function resolveCell(reference: ReferenceExpression, context: DocumentExpressionContext): EvaluationResult {
  const resolved = referencedEntry(reference, context)
  const address = cellAddressToIndexes(reference.path[0] ?? '')
  if (!resolved || !address) return UNRESOLVED_RESULT

  const build = buildReferencedWorkbook(resolved, context)
  try {
    const rawContent = build.model.getCellContent(SHEET_INDEX, address.row, address.column)
    const value = rawContent.trimStart().startsWith('=')
      ? build.model.getFormattedCellValue(SHEET_INDEX, address.row, address.column)
      : rawContent
    return { resolved: true, value }
  } finally {
    build.model.free()
  }
}

function evaluateReference(reference: ReferenceExpression, context: DocumentExpressionContext): EvaluationResult {
  if (reference.kind === 'cell') return resolveCell(reference, context)
  if (reference.kind === 'line') return resolveLine(reference, context)
  return resolveProperty(reference, context)
}

function evaluateExpression(ast: DocumentExpressionAst, context: DocumentExpressionEvaluationContext): EvaluationResult {
  if (ast.type === 'literal') return { resolved: true, value: ast.value }
  if (ast.type === 'reference') return evaluateReference(ast, context)
  if (ast.type === 'binary') {
    const left = evaluateExpression(ast.left, context)
    const right = evaluateExpression(ast.right, context)
    return left.resolved && right.resolved
      ? { resolved: true, value: `${valueText(left.value)}${valueText(right.value)}` }
      : UNRESOLVED_RESULT
  }

  return evaluateCallExpression(ast, context)
}

function resolvedArgumentValue(result: EvaluationResult): DocumentExpressionValue {
  return result.resolved ? result.value : null
}

function unresolvedResult(result: EvaluationResult): boolean {
  return !result.resolved
}

function evaluateCallExpression(ast: CallExpression, context: DocumentExpressionEvaluationContext): EvaluationResult {
  const evaluatedArgs = ast.args.map((arg) => evaluateExpression(arg, context))
  if (ast.name === 'json') {
    return evaluateFunction(ast.name, evaluatedArgs.map(resolvedArgumentValue), context)
  }
  if (ast.name !== 'default' && evaluatedArgs.some(unresolvedResult)) return UNRESOLVED_RESULT
  return evaluateFunction(ast.name, evaluatedArgs.map((arg) => arg.value), context)
}

function unresolvedHtml(source: TemplateSource): HtmlText {
  return escapeHtml(`{{${source}}}`)
}

export function renderDocumentExpressionTemplate({
  compiled,
  context,
}: {
  compiled: CompiledDocumentExpressionTemplate
  context: DocumentExpressionContext
}): RenderedDocumentExpressionTemplate {
  const unresolved: string[] = []
  const evaluationContext: DocumentExpressionEvaluationContext = {
    ...context,
    renderCache: { deepLinkDocumentRoots: null },
  }
  const markup = compiled.parts.map((part) => {
    if (typeof part === 'string') return part
    if (!part.ast) {
      unresolved.push(part.source)
      return unresolvedHtml(part.source)
    }

    const result = evaluateExpression(part.ast, evaluationContext)
    if (!result.resolved) {
      unresolved.push(part.source)
      return unresolvedHtml(part.source)
    }
    if (isHtmlValue(result.value)) return Reflect.get(result.value, 'html')
    return escapeHtml(valueText(result.value))
  }).join('')
  return new RenderedTemplate(markup, unresolved)
}

function collectReferenceDependencies(ast: DocumentExpressionAst, dependencies: ReferenceExpression[]): void {
  if (ast.type === 'reference') {
    if (ast.target !== null) dependencies.push(ast)
  } else if (ast.type === 'binary') {
    collectReferenceDependencies(ast.left, dependencies)
    collectReferenceDependencies(ast.right, dependencies)
  } else if (ast.type === 'call') {
    for (const arg of ast.args) collectReferenceDependencies(arg, dependencies)
  }
}

export function documentExpressionReferences(compiled: CompiledDocumentExpressionTemplate): ReferenceExpression[] {
  const dependencies: ReferenceExpression[] = []
  for (const part of compiled.parts) {
    if (typeof part !== 'string' && part.ast) collectReferenceDependencies(part.ast, dependencies)
  }
  return dependencies
}

function dependencyFormula(reference: ReferenceExpression): string | null {
  if (!reference.target) return null
  if (reference.kind === 'cell') return `=[[${reference.target}]].${reference.path[0] ?? ''}`
  if (reference.kind === 'line') return `=[[${reference.target}]].${reference.path[0] ?? ''}`
  return `=[[${reference.target}]].${reference.path.join('.')}`
}

export function documentExpressionDependencySource(compiled: CompiledDocumentExpressionTemplate): string {
  const lines = new Set<string>()
  for (const reference of documentExpressionReferences(compiled)) {
    const formula = dependencyFormula(reference)
    if (formula) lines.add(formula)
  }
  return Array.from(lines).join('\n')
}
