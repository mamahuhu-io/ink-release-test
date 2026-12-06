import { useState } from 'react'
import { CaretUp, Check } from '@phosphor-icons/react'
import { Button } from '../ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'
import { translate, type AppLocale, type TranslationKey } from '../../lib/i18n'
import { trackEvent } from '../../lib/telemetry'
import type { DocumentStatistics, StatisticsUnit } from '../../utils/documentStatistics'

const STORAGE_KEY = 'ink:document-statistics-unit'
const UNITS: StatisticsUnit[] = ['words', 'characters', 'compactCharacters', 'lines']
const LABELS: Record<StatisticsUnit, TranslationKey> = {
  words: 'statistics.words', characters: 'statistics.characters',
  compactCharacters: 'statistics.compactCharacters', lines: 'statistics.lines',
}
const SUMMARIES: Record<StatisticsUnit, TranslationKey> = {
  words: 'statistics.summary.words', characters: 'statistics.summary.characters',
  compactCharacters: 'statistics.summary.characters', lines: 'statistics.summary.lines',
}

function readUnit(): StatisticsUnit {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return UNITS.find(unit => unit === stored) ?? 'words'
  } catch { return 'words' }
}

function rememberUnit(unit: StatisticsUnit): void {
  try { localStorage.setItem(STORAGE_KEY, unit) } catch { /* In-memory choice still works. */ }
}

interface StatisticsProps {
  total: DocumentStatistics
  selected: DocumentStatistics | null
  locale?: AppLocale
}

function StatisticsRows({ total, selected, locale = 'en', unit, onChoose }: StatisticsProps & {
  unit: StatisticsUnit
  onChoose: (unit: StatisticsUnit) => void
}) {
  return <div className="space-y-1">
    <div className="flex justify-end gap-4 px-2 text-xs text-muted-foreground">
      {selected && <span className="w-16 text-right">{translate(locale, 'statistics.selection')}</span>}
      <span className="w-24 text-right">{translate(locale, 'statistics.document')}</span>
    </div>
    {UNITS.map(key => <Button key={key} variant="ghost" className="h-auto w-full justify-start gap-2 px-2 py-2 text-xs" aria-pressed={unit === key} onClick={() => onChoose(key)}>
      <Check size={12} className={unit === key ? 'shrink-0' : 'invisible shrink-0'} />
      <span className="flex-1 whitespace-normal text-left">{translate(locale, LABELS[key])}</span>
      {selected && <span className="w-16 shrink-0 text-right tabular-nums">{selected[key].toLocaleString(locale)}</span>}
      <span className="w-24 shrink-0 text-right tabular-nums">{total[key].toLocaleString(locale)}</span>
    </Button>)}
  </div>
}

export function DocumentStatisticsButton({ total, selected, locale = 'en' }: StatisticsProps) {
  const [unit, setUnit] = useState(readUnit)
  const [open, setOpen] = useState(false)
  const summary = translate(locale, SUMMARIES[unit], { count: (selected ?? total)[unit].toLocaleString(locale) })
  const label = selected ? translate(locale, 'statistics.selected', { count: summary }) : summary
  const choose = (next: StatisticsUnit) => {
    setUnit(next)
    rememberUnit(next)
    trackEvent('document_statistics_unit_changed', { unit: next })
    setOpen(false)
  }
  return <Popover open={open} onOpenChange={next => {
    setOpen(next)
    if (next) trackEvent('document_statistics_opened', { unit, scope: selected ? 'selection' : 'document' })
  }}>
    <PopoverTrigger asChild>
      <Button variant="ghost" size="xs" data-testid="document-statistics-trigger" data-document-statistics className="h-6 gap-1 px-1 text-xs font-normal text-muted-foreground tabular-nums" aria-label={`${translate(locale, 'statistics.title')}: ${label}`}>
        {label}<CaretUp size={10} />
      </Button>
    </PopoverTrigger>
    <PopoverContent side="top" align="end" className="w-[min(26rem,calc(100vw-1rem))] p-3" data-document-statistics aria-label={translate(locale, 'statistics.title')}>
      <p className="mb-3 text-sm font-medium">{translate(locale, 'statistics.title')}</p>
      <StatisticsRows total={total} selected={selected} locale={locale} unit={unit} onChoose={choose} />
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{translate(locale, 'statistics.description')}</p>
    </PopoverContent>
  </Popover>
}
