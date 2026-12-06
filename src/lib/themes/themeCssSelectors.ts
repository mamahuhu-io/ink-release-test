import contract from './themeContract.json'

const ELEMENTS: Record<string, string> = contract.selectors

function ordinaryElementSelector(segment: string): string {
  const match = /^(.*?)(:hover|:nth-child\((?:odd|even)\)|:first-child|:last-child)?$/.exec(segment)
  if (!match || !Object.hasOwn(ELEMENTS, match[1])) throw new Error('Unsupported theme selector')
  return ELEMENTS[match[1]] + (match[2] ?? '')
}

function elementSelector(segment: string): string {
  const callout = /^\.ink-callout\[data-type="([a-z]+)"\]$/.exec(segment)
  if (callout && contract.calloutTypes.includes(callout[1])) return `.ink-callout[data-callout-type="${callout[1]}"]`
  for (const suffix of contract.states['.ink-task-box']) if (segment === `.ink-task-box${suffix}`) return ELEMENTS['.ink-task-box'] + suffix

  const heading = /^\.ink-heading\[data-level="([1-4])"\]$/.exec(segment)
  return heading ? `h${heading[1]}` : ordinaryElementSelector(segment)
}

export function scopedThemeSelector(selector: string, id: string): string {
  if (!/^[a-z][a-z0-9-]{0,63}$/.test(id)) throw new Error('Invalid theme ID')
  const tokens = selector.trim().split(/\s+/)
  if (tokens.shift() !== '.ink-content' || tokens.length > 8) throw new Error('Selector must start with .ink-content')
  // Keep the existing selector weight using the editor structure, independent of print state.
  const scope = `html[data-ink-theme="${id}"] body:has(.editor__blocknote-container) .editor__blocknote-container .bn-editor`
  const compiled = tokens.map((segment, index) => {
    if (segment !== '>') return elementSelector(segment)
    if (index === 0 || index === tokens.length - 1 || tokens[index - 1] === '>') throw new Error('Invalid child selector')
    return segment
  })
  return [scope, ...compiled].join(' ')
}
