import emojiData from 'unicode-emoji-json'

/**
 * Detects whether a string is a single emoji (as opposed to a Phosphor icon name).
 * Used to differentiate emoji note icons from kebab-case Phosphor icon names.
 */
export function isEmoji(value: string): boolean {
  if (!value) return false
  // Phosphor icon names are always lowercase ASCII with hyphens
  if (/^[a-z][a-z0-9-]*$/.test(value)) return false
  // Match a single emoji (including compound emoji with ZWJ, skin tones, variation selectors, flags)
  const emojiRegex = /^(\p{Emoji_Presentation}|\p{Emoji}\ufe0f)(\u200d(\p{Emoji_Presentation}|\p{Emoji}\ufe0f)|\p{Emoji_Modifier})*$/u
  return emojiRegex.test(value)
}

export interface EmojiEntry {
  emoji: string
  name: string
  group: string
}

type RawEmojiData = Record<string, { name: string; group: string }>

const raw = emojiData as RawEmojiData

/** Full emoji list with English names and categories. */
export const ALL_EMOJIS: EmojiEntry[] = Object.entries(raw).map(([emoji, data]) => ({
  emoji,
  name: data.name,
  group: data.group,
}))

/** Searches emojis by English name. Returns matching entries. */
export function searchEmojis(query: string): EmojiEntry[] {
  if (!query.trim()) return ALL_EMOJIS
  const terms = query.toLowerCase().trim().split(/\s+/)
  return ALL_EMOJIS.filter(e => {
    const name = e.name.toLowerCase()
    return terms.every(t => name.includes(t))
  })
}
