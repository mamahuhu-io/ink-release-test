import { useCallback, useMemo } from 'react'
import type { DefaultReactGridSuggestionItem, useCreateBlockNote } from '@blocknote/react'
import { trackEvent } from '../lib/telemetry'
import { createTranslator, type AppLocale } from '../lib/i18n'
import { searchEmojis, type EmojiEntry } from '../utils/emoji'
import { getInkSlashMenuItems } from './inkEditorFormattingConfig'

const EMOJI_SHORTCODE_RESULT_LIMIT = 80
export type SuggestionAction = () => void
type SuggestionItemWithClick = { onItemClick?: SuggestionAction }
type EmojiSuggestionItem = DefaultReactGridSuggestionItem & { group: string; name: string }
interface SuggestionMenuItemsOptions {
  editor: ReturnType<typeof useCreateBlockNote>
  locale: AppLocale
  runEditorAction: (action: SuggestionAction) => void
}

function emojiSuggestionRank(entry: EmojiEntry, query: string): number {
  const normalizedName = entry.name.toLowerCase()
  const tokens = normalizedName.split(/[^a-z0-9]+/).filter(Boolean)
  if (normalizedName === query) return 0
  if (tokens.includes(query)) return 1
  if (tokens.some((token) => token.startsWith(query))) return 2
  return normalizedName.startsWith(query) ? 3 : 4
}

function guardSuggestionMenuItems<T extends SuggestionItemWithClick>(
  items: T[],
  runEditorAction: (action: SuggestionAction) => void,
): T[] {
  return items.map((item) => {
    if (!item.onItemClick) return item

    const onItemClick = item.onItemClick
    return {
      ...item,
      onItemClick: () => runEditorAction(onItemClick),
    }
  })
}

function useEmojiSuggestionItems(
  editor: ReturnType<typeof useCreateBlockNote>,
  runEditorAction: (action: SuggestionAction) => void,
) {
  return useCallback(async (query: string): Promise<EmojiSuggestionItem[]> => {
    const normalizedQuery = (query.startsWith(':') ? query.slice(1) : query).trim().toLowerCase()
    if (!normalizedQuery) return []

    return searchEmojis(normalizedQuery)
      .sort((left, right) => (
        emojiSuggestionRank(left, normalizedQuery)
        - emojiSuggestionRank(right, normalizedQuery)
        || left.name.localeCompare(right.name)
      ))
      .slice(0, EMOJI_SHORTCODE_RESULT_LIMIT)
      .map((entry) => ({
        group: entry.group,
        icon: <span title={entry.name}>{entry.emoji}</span>,
        id: entry.emoji,
        name: entry.name,
        onItemClick: () => {
          runEditorAction(() => {
            editor.insertInlineContent(entry.emoji, { updateSelection: true })
            trackEvent('emoji_shortcode_inserted', { group: entry.group })
          })
        },
      }))
  }, [editor, runEditorAction])
}

function useSlashMenuItems(
  editor: ReturnType<typeof useCreateBlockNote>,
  runEditorAction: (action: SuggestionAction) => void,
  t: ReturnType<typeof createTranslator>,
) {
  return useCallback(async (query: string) => {
    try {
      return guardSuggestionMenuItems(
        await Promise.resolve(getInkSlashMenuItems(editor, query, {
          calloutTitle: t('editor.slash.callout'),
          calloutTypeTitles: {
            abstract: t('editor.slash.callout.abstract'),
            bug: t('editor.slash.callout.bug'),
            danger: t('editor.slash.callout.danger'),
            example: t('editor.slash.callout.example'),
            failure: t('editor.slash.callout.failure'),
            info: t('editor.slash.callout.info'),
            note: t("editor.slash.callout.document"),
            question: t('editor.slash.callout.question'),
            quote: t('editor.slash.callout.quote'),
            success: t('editor.slash.callout.success'),
            tip: t('editor.slash.callout.tip'),
            todo: t('editor.slash.callout.todo'),
            warning: t('editor.slash.callout.warning'),
          },
          dateTitle: t('editor.slash.date'),
          datetimeTitle: t('editor.slash.datetime'),
          sandboxBlockTitle: t('editor.slash.htmlBlock'),
          mathTitle: t('editor.slash.math'),
          timeTitle: t('editor.slash.time'),
        })),
        runEditorAction,
      )
    } catch (error) {
      console.warn('[editor] Ignored stale slash menu query:', error)
      return []
    }
  }, [editor, runEditorAction, t])
}

export function useSuggestionMenuItems(options: SuggestionMenuItemsOptions) {
  const t = useMemo(() => createTranslator(options.locale), [options.locale])
  const getEmojiItems = useEmojiSuggestionItems(options.editor, options.runEditorAction)
  const getSlashMenuItems = useSlashMenuItems(options.editor, options.runEditorAction, t)
  return { getEmojiItems, getSlashMenuItems }
}
