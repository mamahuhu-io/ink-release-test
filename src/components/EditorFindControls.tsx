import { CaretRight as ChevronRight, CaretUp as ChevronUp, CaretDown as ChevronDown, X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { translate, type AppLocale } from '../lib/i18n'
import type { FindControlsProps, ReplaceControlsProps } from './rawEditorFindControlTypes'
import type { RawEditorFindController } from './rawEditorFindTypes'

function FindNavigationControls({
  hasMatches,
  locale,
  moveNext,
  movePrevious,
}: Pick<FindControlsProps, 'hasMatches' | 'locale' | 'moveNext' | 'movePrevious'>) {
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={translate(locale, 'editor.find.previousMatch')}
        title={translate(locale, 'editor.find.previousMatch')}
        disabled={!hasMatches}
        onClick={movePrevious}
      >
        <ChevronUp />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={translate(locale, 'editor.find.nextMatch')}
        title={translate(locale, 'editor.find.nextMatch')}
        disabled={!hasMatches}
        onClick={moveNext}
      >
        <ChevronDown />
      </Button>
    </>
  )
}

function FindModeControls({
  caseSensitive,
  close,
  locale,
  regex,
  toggleCaseSensitive,
  toggleRegex,
}: Pick<FindControlsProps, 'caseSensitive' | 'close' | 'locale' | 'regex' | 'toggleCaseSensitive' | 'toggleRegex'>) {
  return (
    <>
      <Button
        type="button"
        variant={regex ? 'secondary' : 'ghost'}
        size="xs"
        aria-label={translate(locale, 'editor.find.regex')}
        aria-pressed={regex}
        title={translate(locale, 'editor.find.regex')}
        onClick={toggleRegex}
      >
        .*
      </Button>
      <Button
        type="button"
        variant={caseSensitive ? 'secondary' : 'ghost'}
        size="xs"
        aria-label={translate(locale, 'editor.find.matchCase')}
        aria-pressed={caseSensitive}
        title={translate(locale, 'editor.find.matchCase')}
        onClick={toggleCaseSensitive}
      >
        Aa
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={translate(locale, 'editor.find.close')}
        title={translate(locale, 'editor.find.close')}
        onClick={close}
      >
        <X />
      </Button>
    </>
  )
}

function FindControls(options: FindControlsProps & { sourceMode?: boolean }) {
  const { findInputRef, handleFindChange, handleFindKeyDown, locale, onReplaceOpenChange, query, replaceOpen, status } = options
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Button
        type="button"
        variant="ghost"
        size={options.sourceMode ? 'icon-xs' : 'xs'}
        aria-label={
          !options.sourceMode ? translate(locale, 'editor.find.replaceInSource') : replaceOpen ? translate(locale, 'editor.find.hideReplace') : translate(locale, 'editor.find.showReplace')
        }
        title={
          !options.sourceMode ? translate(locale, 'editor.find.replaceInSource') : replaceOpen ? translate(locale, 'editor.find.hideReplace') : translate(locale, 'editor.find.showReplace')
        }
        onClick={() => onReplaceOpenChange(!replaceOpen)}
      >
        {options.sourceMode ? <ChevronRight className={cn('transition-transform', replaceOpen && 'rotate-90')} /> : translate(locale, 'editor.find.replaceInSource')}
      </Button>
      <Input
        ref={findInputRef}
        type="search"
        aria-label={translate(locale, 'editor.find.findLabel')}
        placeholder={translate(locale, 'editor.find.findPlaceholder')}
        value={query}
        onChange={handleFindChange}
        onKeyDown={handleFindKeyDown}
        className="h-7 min-w-[12rem] flex-1 rounded px-2 text-xs"
        data-testid="raw-editor-find-input"
      />
      <span
        className="min-w-[4.75rem] text-right text-xs text-muted-foreground"
        aria-live="polite"
        data-testid="raw-editor-find-count"
      >
        {status}
      </span>
      <FindNavigationControls {...options} />
      <FindModeControls {...options} />
    </div>
  )
}

function ReplaceControls({
  hasMatches,
  locale,
  replaceAll,
  replaceCurrent,
  replacement,
  setReplacement,
}: ReplaceControlsProps) {
  return (
    <div className="ml-[1.875rem] flex min-w-0 items-center gap-1.5">
      <Input
        type="text"
        aria-label={translate(locale, 'editor.find.replaceLabel')}
        placeholder={translate(locale, 'editor.find.replacePlaceholder')}
        value={replacement}
        onChange={(event) => setReplacement(event.target.value)}
        className="h-7 min-w-[12rem] flex-1 rounded px-2 text-xs"
        data-testid="raw-editor-replace-input"
      />
      <Button type="button" variant="outline" size="xs" disabled={!hasMatches} onClick={replaceCurrent}>
        {translate(locale, 'editor.find.replace')}
      </Button>
      <Button type="button" variant="outline" size="xs" disabled={!hasMatches} onClick={replaceAll}>
        {translate(locale, 'editor.find.replaceAll')}
      </Button>
    </div>
  )
}

export function EditorFindBarContent({
  controller,
  locale,
  onReplaceOpenChange,
  replaceOpen,
  sourceMode,
}: {
  sourceMode?: boolean
  controller: RawEditorFindController
  locale: AppLocale
  onReplaceOpenChange: (open: boolean) => void
  replaceOpen: boolean
}) {
  return (
    <>
      <FindControls
        {...controller}
        sourceMode={sourceMode}
        locale={locale}
        onReplaceOpenChange={onReplaceOpenChange}
        replaceOpen={replaceOpen}
      />
      {replaceOpen && <ReplaceControls {...controller} locale={locale} />}
    </>
  )
}
