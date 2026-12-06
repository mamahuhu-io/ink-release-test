import postcss, { type Declaration, type Rule } from 'postcss'
import { scopedThemeSelector } from './themeCssSelectors'
import { validateThemeDeclaration } from './themeCssValues'

function adaptDeclaration(declaration: Declaration, selector: string): void {
  if (selector.endsWith('mark.markdown-highlight')) {
    const role = { 'background-color': '--theme-highlight-background', color: '--theme-highlight-text' }
    if (Object.hasOwn(role, declaration.prop)) declaration.prop = Reflect.get(role, declaration.prop)
  }
  if (/data-content-type="(?:bulletListItem|numberedListItem)"\]$/.test(selector) && declaration.prop === 'color') declaration.prop = '--theme-list-marker-color'
  if (declaration.prop === 'max-width' && selector.endsWith('.bn-editor')) declaration.prop = '--editor-max-width'
  adaptCodeDeclaration(declaration, selector)
}

function adaptCodeDeclaration(declaration: Declaration, selector: string): void {
  if (!selector.endsWith('[data-content-type="codeBlock"]')) return
  const aliases: Record<string, string> = { 'background-color': '--editor-code-block-background', color: '--editor-code-block-text' }
  if (Object.hasOwn(aliases, declaration.prop)) declaration.prop = aliases[declaration.prop]
}

function compileRule(node: Rule, id: string): void {
    try { node.selector = node.selectors.map(selector => scopedThemeSelector(selector, id)).join(', ') }
    catch (error) { throw node.error(String(error)) }
    for (const declaration of node.nodes) {
      if (declaration.type !== 'decl') throw declaration.error('Nested rules are not allowed')
      if (declaration.important) throw declaration.error('!important is not allowed')
      try { validateThemeDeclaration(declaration.prop, declaration.value) }
      catch (error) { throw declaration.error(String(error)) }
      adaptDeclaration(declaration, node.selector)
    }
}

export function compileThemeCss(text: string, filename: string, id: string): string {
  if (new TextEncoder().encode(text).length > 131072) throw new Error(`${filename}: stylesheet too large`)
  const root = postcss.parse(text, { from: filename })
  root.walkComments(comment => { comment.remove() })
  for (const node of root.nodes) {
    if (node.type !== 'rule') throw node.error('Only editor style rules are allowed')
    compileRule(node, id)
  }
  return `@media screen {\n${root.toString()}\n}`
}
