import { GearSix as Settings, Moon, Sun } from '@phosphor-icons/react'
import { Button } from '../ui/button'
import { ActionTooltip } from '../ui/action-tooltip'
import { translate, type AppLocale } from '../../lib/i18n'
import type { ThemeMode } from '../../lib/themeMode'
import { formatShortcutDisplay } from '../../hooks/appCommandCatalog'
import { ICON_STYLE } from './styles'

const SETTINGS_SHORTCUT = { shortcut: formatShortcutDisplay({ display: '⌘,' }) }
const ZOOM_RESET_SHORTCUT = { shortcut: formatShortcutDisplay({ display: '⌘0' }) }

export function StatusBarZoom({ zoomLevel, onZoomReset, locale }: {
  zoomLevel: number
  onZoomReset?: () => void
  locale: AppLocale
}) {
  return <>
      {zoomLevel === 100 ? null : (
        <ActionTooltip
          copy={{
            label: translate(locale, 'status.zoom.reset'),
            ...ZOOM_RESET_SHORTCUT,
          }}
          side="top"
        >
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="h-auto rounded-sm px-1 py-0.5 text-[12px] font-medium text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground"
            onClick={onZoomReset}
            aria-label={translate(locale, 'status.zoom.reset')}
            data-testid="status-zoom"
          >
            <span style={ICON_STYLE}>{zoomLevel}%</span>
          </Button>
        </ActionTooltip>
      )}
  </>
}

export function StatusBarAppearance({ themeMode, onToggleThemeMode, onOpenSettings, locale }: {
  themeMode: ThemeMode
  onToggleThemeMode?: () => void
  onOpenSettings?: () => void
  locale: AppLocale
}) {
  const ThemeIcon = themeMode === 'dark' ? Sun : Moon
  const themeTooltip = { label: translate(locale, themeMode === 'dark' ? 'status.theme.light' : 'status.theme.dark') }
  return <>
      <ActionTooltip copy={themeTooltip} side="top" align="end" contentTestId="status-theme-mode-tooltip">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground"
          onClick={onToggleThemeMode}
          disabled={!onToggleThemeMode}
          aria-label={themeTooltip.label}
          data-testid="status-theme-mode"
        >
          <ThemeIcon size={14} weight="regular" />
        </Button>
      </ActionTooltip>
      <ActionTooltip
        copy={{
          label: translate(locale, 'status.settings.open'),
          ...SETTINGS_SHORTCUT,
        }}
        side="top"
        align="end"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground"
          onClick={onOpenSettings}
          aria-label={translate(locale, 'status.settings.open')}
          data-testid="status-settings"
        >
          <Settings size={14} weight="regular" />
        </Button>
      </ActionTooltip>
  </>
}
