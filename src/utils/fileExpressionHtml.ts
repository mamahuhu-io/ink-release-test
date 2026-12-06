import type { HtmlText } from './fileExpressionTypes'

export function escapeHtml(value: HtmlText): HtmlText {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
