import type { FileEntry } from '../types'
import { buildInkDeepLinkForEntry, type DeepLinkDocumentRoot } from './deepLinks'

import { labelFromWorkspacePath, documentRootPathForEntry } from './workspaces'
import { resolveEntry, wikilinkDisplay, wikilinkTarget } from './wikilink'
import type { DateStylePreset } from './fileExpressionTypes'
import type { EvaluationResult } from './fileExpressionTypes'
import type { HtmlText } from './fileExpressionTypes'
import type { HtmlExpressionValue } from './fileExpressionTypes'
import type { DocumentExpressionValue } from './fileExpressionTypes'
import type { DisplayText } from './fileExpressionTypes'
import type { LocaleTag } from './fileExpressionTypes'
import type { DateFormatName } from './fileExpressionTypes'
import type { PropertyKey } from './fileExpressionTypes'
import type { PropertyPath } from './fileExpressionTypes'
import type { DocumentExpressionContext } from './fileExpressionTypes'
import type { DocumentExpressionEvaluationContext } from './fileExpressionTypes'
import type { DocumentExpressionArrayValue } from './fileExpressionTypes'
import type { ExpressionFunctionName } from './fileExpressionTypes'

const DATE_STYLE_PRESETS = new Set<DateStylePreset>(['short', 'medium', 'long'])

export const UNRESOLVED_RESULT: EvaluationResult = { resolved: false, value: null }

function htmlValue(html: HtmlText): HtmlExpressionValue {
  return { html, type: 'html' }
}

export function isHtmlValue(value: DocumentExpressionValue): value is HtmlExpressionValue {
  return value !== null && !Array.isArray(value) && typeof value === 'object'
}

export function valueText(value: DocumentExpressionValue): string {
  if (value === null) return ''
  if (Array.isArray(value)) return value.map(String).join(', ')
  if (isHtmlValue(value)) return Reflect.get(value, 'html')
  return String(value)
}

function isEmptyValue(value: DocumentExpressionValue): boolean {
  if (Array.isArray(value)) return value.length === 0
  return value === null || value === ''
}

function numberValue(value: DocumentExpressionValue): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string' || value.trim() === '') return null

  const parsed = Number(value.replace(/[$€£,\s]/g, ''))
  return Number.isFinite(parsed) ? parsed : null
}

function integerArgument(value: DocumentExpressionValue): number | null {
  const number = numberValue(value)
  return number === null ? null : Math.max(0, Math.trunc(number))
}

function stringArgument(value: DocumentExpressionValue): string {
  return valueText(value)
}

function titleCase(value: DisplayText): DisplayText {
  return value.replace(/\b([A-Za-z])([A-Za-z]*)/g, (_match, first: string, rest: string) => (
    `${first.toUpperCase()}${rest.toLowerCase()}`
  ))
}

function truncateValue(value: DisplayText, length: DocumentExpressionValue, suffix: DocumentExpressionValue): DisplayText {
  const maxLength = integerArgument(length) ?? value.length
  const suffixText = suffix === null ? '...' : stringArgument(suffix)
  return value.length > maxLength ? `${value.slice(0, maxLength)}${suffixText}` : value
}

function formatNumber(value: DocumentExpressionValue, digits: DocumentExpressionValue, locale: LocaleTag): string | null {
  const number = numberValue(value)
  if (number === null) return null
  const fractionDigits = integerArgument(digits)
  return new Intl.NumberFormat(locale, fractionDigits === null ? {} : {
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
  }).format(number)
}

function formatPercent(value: DocumentExpressionValue, digits: DocumentExpressionValue, locale: LocaleTag): string | null {
  const number = numberValue(value)
  if (number === null) return null
  const fractionDigits = integerArgument(digits)
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: fractionDigits ?? 0,
    minimumFractionDigits: fractionDigits ?? 0,
    style: 'percent',
  }).format(number)
}

function formatCurrency(
  value: DocumentExpressionValue,
  currency: DocumentExpressionValue,
  digits: DocumentExpressionValue,
  locale: LocaleTag,
): string | null {
  const number = numberValue(value)
  const currencyCode = stringArgument(currency).trim().toUpperCase()
  if (number === null || !/^[A-Z]{3}$/.test(currencyCode)) return null

  const fractionDigits = integerArgument(digits)
  return new Intl.NumberFormat(locale, {
    currency: currencyCode,
    maximumFractionDigits: fractionDigits ?? undefined,
    minimumFractionDigits: fractionDigits ?? undefined,
    style: 'currency',
  }).format(number)
}

function dateValue(value: DocumentExpressionValue): Date | null {
  const date = new Date(valueText(value))
  return Number.isNaN(date.getTime()) ? null : date
}

function isDateStylePreset(format: DateFormatName): format is DateStylePreset {
  return DATE_STYLE_PRESETS.has(format as DateStylePreset)
}

function formattedIsoDate(date: Date): string {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

function formattedDatePreset(date: Date, format: DateFormatName, locale: LocaleTag): string {
  if (isDateStylePreset(format)) {
    return new Intl.DateTimeFormat(locale, { dateStyle: format }).format(date)
  }
  if (format === 'YYYY-MM-DD') {
    return formattedIsoDate(date)
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date)
}

function formatDate(value: DocumentExpressionValue, format: DocumentExpressionValue, locale: LocaleTag): string | null {
  const date = dateValue(value)
  const requestedFormat = format === null || format === false || format === 0 || format === ''
    ? 'medium'
    : format
  return date ? formattedDatePreset(date, stringArgument(requestedFormat), locale) : null
}

export function normalizedPropertyKey(key: PropertyKey): PropertyKey {
  return key.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

export function matchingRecordValue<T>(values: Record<PropertyKey, T>, path: PropertyPath): T | null {
  const key = path[0]
  if (path.length !== 1 || !key) return null
  if (Object.hasOwn(values, key)) return Reflect.get(values, key) ?? null

  const normalized = normalizedPropertyKey(key)
  for (const [candidateKey, value] of Object.entries(values)) {
    if (normalizedPropertyKey(candidateKey) === normalized) return value
  }
  return null
}

function addDeepLinkDocumentRoot(documentRootsByPath: Map<string, DeepLinkDocumentRoot>, documentRoot: DeepLinkDocumentRoot | null | undefined): void {
  if (!documentRoot) return

  const path = documentRoot.path.trim()
  if (!path || documentRootsByPath.has(path)) return
  documentRootsByPath.set(path, documentRoot)
}

function fallbackDeepLinkDocumentRoot(documentRootPath: string | undefined): DeepLinkDocumentRoot | null {
  const path = documentRootPath?.trim() ?? ''
  return path ? { label: labelFromWorkspacePath(path), path } : null
}

function expressionDeepLinkDocumentRoots(context: DocumentExpressionContext): DeepLinkDocumentRoot[] {
  const documentRootsByPath = new Map<string, DeepLinkDocumentRoot>()
  addDeepLinkDocumentRoot(documentRootsByPath, context.sourceEntry?.workspace)
  for (const entry of context.entries) addDeepLinkDocumentRoot(documentRootsByPath, entry.workspace)
  addDeepLinkDocumentRoot(documentRootsByPath, fallbackDeepLinkDocumentRoot(context.documentRootPath))
  return [...documentRootsByPath.values()]
}

function cachedDeepLinkDocumentRoots(context: DocumentExpressionEvaluationContext): DeepLinkDocumentRoot[] {
  context.renderCache.deepLinkDocumentRoots ??= expressionDeepLinkDocumentRoots(context)
  return context.renderCache.deepLinkDocumentRoots
}

function entryDeepLink(entry: FileEntry, context: DocumentExpressionEvaluationContext): string | null {
  const fallbackDocumentRootPath = context.documentRootPath ?? context.sourceEntry?.workspace?.path ?? ''
  const documentRootPath = documentRootPathForEntry(entry, fallbackDocumentRootPath)
  if (!documentRootPath) return null

  const result = buildInkDeepLinkForEntry({
    entry,
    documentRootPath,
    documentRoots: cachedDeepLinkDocumentRoots(context),
  })
  return result.ok ? result.url : null
}

function documentTarget(value: DocumentExpressionValue): string | null {
  const text = valueText(value).trim()
  if (!text) return null
  return text.startsWith('[[') && text.endsWith(']]') ? wikilinkTarget(text) : text
}

function wikilinkAlias(ref: string): string | null {
  if (!ref.startsWith('[[') || !ref.endsWith(']]')) return null

  const inner = ref.replace(/^\[\[|\]\]$/g, '')
  const pipeIndex = inner.indexOf('|')
  return pipeIndex === -1 ? null : inner.slice(pipeIndex + 1)
}

function documentLabel(
  value: DocumentExpressionValue,
  entry: FileEntry | null,
): string {
  const text = valueText(value).trim()
  const alias = wikilinkAlias(text)
  if (alias) return alias
  if (text.startsWith('[[') && text.endsWith(']]')) return entry?.title ?? wikilinkDisplay(text)
  return entry?.title ?? text
}

function isWikilinkValue(value: DocumentExpressionValue): boolean {
  const text = valueText(value).trim()
  return text.startsWith('[[') && text.endsWith(']]')
}

function resolveDocumentTarget(target: string | null, context: DocumentExpressionEvaluationContext): FileEntry | null {
  return target ? resolveEntry(context.entries, target, context.sourceEntry ?? undefined) ?? null : null
}

function documentJsonValue(value: DocumentExpressionValue, context: DocumentExpressionEvaluationContext): Record<string, unknown> {
  const target = documentTarget(value)
  const entry = resolveDocumentTarget(target, context)
  return {
    deepLink: entry ? entryDeepLink(entry, context) : null,
    path: entry?.path ?? null,
    raw: valueText(value),
    status: entry?.status ?? null,
    target,
    title: documentLabel(value, entry),
  }
}

function arrayJsonValue(values: DocumentExpressionArrayValue, context: DocumentExpressionEvaluationContext): unknown {
  return values.every((value) => isWikilinkValue(value))
    ? values.map((value) => documentJsonValue(value, context))
    : values
}

function expressionJsonValue(value: DocumentExpressionValue, context: DocumentExpressionEvaluationContext): unknown {
  if (Array.isArray(value)) return arrayJsonValue(value, context)
  if (isWikilinkValue(value)) return documentJsonValue(value, context)
  return value
}

function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</gu, '\\u003c')
    .replace(/>/gu, '\\u003e')
    .replace(/&/gu, '\\u0026')
    .replace(/\u2028/gu, '\\u2028')
    .replace(/\u2029/gu, '\\u2029')
}

function evaluateTextFunction(name: ExpressionFunctionName, args: DocumentExpressionValue[]): DocumentExpressionValue {
  const [input = null, option = null, extra = null] = args
  const value = stringArgument(input)
  if (name === 'upper') return value.toUpperCase()
  if (name === 'lower') return value.toLowerCase()
  if (name === 'title') return titleCase(value)
  if (name === 'trim') return value.trim()
  if (name === 'truncate') return truncateValue(value, option, extra)
  if (name === 'replace') return value.split(stringArgument(option)).join(stringArgument(extra))
  return null
}

function roundedValue(value: DocumentExpressionValue, precision: DocumentExpressionValue): DocumentExpressionValue {
  const number = numberValue(value)
  if (number === null) return null
  const digits = integerArgument(precision) ?? 0
  const factor = 10 ** digits
  return Math.round(number * factor) / factor
}

function evaluateNumberFunction(
  name: ExpressionFunctionName,
  args: DocumentExpressionValue[],
  locale: LocaleTag,
): DocumentExpressionValue {
  const [value = null, option = null, extra = null] = args
  if (name === 'round') return roundedValue(value, option)
  if (name === 'formatNumber') return formatNumber(value, option, locale)
  if (name === 'formatPercent') return formatPercent(value, option, locale)
  if (name === 'formatCurrency') return formatCurrency(value, option, extra, locale)
  return null
}

function evaluateMarkupFunction(
  name: ExpressionFunctionName,
  args: DocumentExpressionValue[],
  context: DocumentExpressionEvaluationContext,
): EvaluationResult | null {
  if (name === 'json') return { resolved: true, value: htmlValue(safeJson(expressionJsonValue(args[0] ?? null, context))) }
  return null
}

function evaluateValueFunction(
  name: ExpressionFunctionName,
  args: DocumentExpressionValue[],
  locale: LocaleTag,
): EvaluationResult | null {
  const [value = null, option = null] = args
  if (name === 'default') return { resolved: true, value: isEmptyValue(value) ? option : value }
  if (name === 'isEmpty') return { resolved: true, value: isEmptyValue(value) }
  if (name === 'formatDate') return { resolved: true, value: formatDate(value, option ?? 'medium', locale) }
  return null
}

export function evaluateFunction(
  name: ExpressionFunctionName,
  args: DocumentExpressionValue[],
  context: DocumentExpressionEvaluationContext,
): EvaluationResult {
  const locale = context.locale ?? 'en-US'
  const markupResult = evaluateMarkupFunction(name, args, context)
  if (markupResult) return markupResult
  const valueResult = evaluateValueFunction(name, args, locale)
  if (valueResult) return valueResult

  const text = evaluateTextFunction(name, args)
  if (text !== null) return { resolved: true, value: text }

  const number = evaluateNumberFunction(name, args, locale)
  return number === null ? UNRESOLVED_RESULT : { resolved: true, value: number }
}
