import { localizedStreamErrorMessage } from '../../lib/localizedStreamError'
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso'
import type { FileEntry } from '../../types'
import { translate, type AppLocale } from '../../lib/i18n'
import { EmptyMessage } from './EmptyMessage'

interface EmptyListState {
  isChangesView: boolean
  changesError: string | null | undefined
  query: string
  locale: AppLocale
}

function changesEmptyText(error: string | null | undefined, locale: AppLocale): string {
  if (!error) return translate(locale, 'documentList.empty.noChanges')
  return translate(locale, 'documentList.empty.changesError', {
    error: localizedStreamErrorMessage({ message: error, locale }),
  })
}

function resolveEmptyText(state: EmptyListState): string {
  if (state.isChangesView) return changesEmptyText(state.changesError, state.locale)
  if (state.query) return translate(state.locale, 'document.search.noMatching')
  return translate(state.locale, 'documentList.empty.noDocuments')
}

interface ListViewProps {
  isChangesView?: boolean
  changesError?: string | null
  searched: FileEntry[]
  query: string
  renderItem: (entry: FileEntry) => React.ReactNode
  virtuosoRef?: React.RefObject<VirtuosoHandle | null>
  locale?: AppLocale
}

export function ListView(props: ListViewProps) {
  const { isChangesView, changesError, searched, query, renderItem, virtuosoRef, locale = 'en' } = props
  const emptyText = resolveEmptyText({
    isChangesView: !!isChangesView,
    changesError: changesError ?? null,
    query,
    locale,
  })

  if (searched.length === 0) {
    return (
      <div className="h-full overflow-y-auto">
        <EmptyMessage text={emptyText} />
      </div>
    )
  }

  return (
    <Virtuoso
      ref={virtuosoRef}
      style={{ height: '100%' }}
      data={searched}
      overscan={200}
      itemContent={(_index, entry) => renderItem(entry)}
    />
  )
}
