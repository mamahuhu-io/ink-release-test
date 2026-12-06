import { useDocumentMenuState } from '../hooks/documentMenuState'
import { captureMenuTextTarget, restoreMenuTextTarget } from '../utils/menuTextTarget'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { getAppCommandMenuSections, getAppMenuItems } from '../hooks/appCommandCatalog'
import { createTranslator, translate, type AppLocale } from '../lib/i18n'
import { Button } from './ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'

type MenuItem =
  | { kind: 'separator' }
  | {
      kind: 'command'
      commandId: string
      label: string
      menuItemId: string
      shortcut?: string
      enabled?: boolean
      checkable?: boolean
    }
  | { kind: 'action'; action: () => void; label: string; shortcut?: string }

type MenuSection = {
  items: ReadonlyArray<MenuItem>
  label: string
}

function menuSections(locale: AppLocale): ReadonlyArray<MenuSection> {
  const t = createTranslator(locale)
  return [
    { label: t('document.menu.settings'), items: getAppMenuItems(t) },
    ...getAppCommandMenuSections(t).filter(section => section.id !== 'menu-Help'),
    {
      label: t('menu.window'),
      items: [
        { kind: 'action', label: t('window.minimize'), action: () => void getCurrentWindow().minimize().catch(() => {}) },
        { kind: 'action', label: t('window.maximize'), action: () => void getCurrentWindow().toggleMaximize().catch(() => {}) },
        { kind: 'separator' },
        { kind: 'action', label: t('window.close'), action: () => void getCurrentWindow().close().catch(() => {}) },
      ],
    },
    ...getAppCommandMenuSections(t).filter(section => section.id === 'menu-Help'),
  ]
}

const MENU_SECTIONS: ReadonlyArray<MenuSection> = menuSections('en')

function getMenuSections(locale: AppLocale): ReadonlyArray<MenuSection> {
  if (locale === 'en') return MENU_SECTIONS
  return menuSections(locale)
}

function triggerMenuCommand(menuItemId: string): void {
  requestAnimationFrame(() => {
    restoreMenuTextTarget()
    const clipboard: Record<string, string> = { 'edit-cut': 'cut', 'edit-copy': 'copy', 'edit-paste': 'paste', 'edit-select-all': 'selectAll' }
    const action = clipboard[menuItemId]
    if (action) { document.execCommand(action); return }
    void invoke('trigger_menu_command', { id: menuItemId }).catch(() => {})
  })
}

function menuSeparatorKey(section: MenuSection, item: MenuItem): string {
  const ordinal = section.items
    .slice(0, section.items.indexOf(item) + 1)
    .filter(candidate => candidate.kind === 'separator')
    .length
  return `${section.label}-separator-${ordinal}`
}

function MenuSectionItems({ section }: { section: MenuSection }) {
  const state = useDocumentMenuState()
  return (
    <>
      {section.items.map((item) => {
        if (item.kind === 'separator') {
          return <DropdownMenuSeparator key={menuSeparatorKey(section, item)} />
        }

        if (item.kind === 'command') {
          const Item = item.checkable ? DropdownMenuCheckboxItem : DropdownMenuItem
          return (
            <Item
              key={item.menuItemId}
              disabled={!(state.enabled[item.menuItemId] ?? item.enabled ?? true)}
              checked={item.checkable ? state.checked[item.menuItemId] ?? false : undefined}
              onSelect={() => triggerMenuCommand(item.menuItemId)}
            >
              <span>{item.label}</span>
              {item.shortcut && (
                <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut>
              )}
            </Item>
          )
        }

        return (
          <DropdownMenuItem key={`${section.label}-${item.label}`} onSelect={item.action}>
            <span>{item.label}</span>
            {item.shortcut && <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut>}
          </DropdownMenuItem>
        )
      })}
    </>
  )
}

function HamburgerIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <line x1="2" y1="4" x2="12" y2="4" />
      <line x1="2" y1="7" x2="12" y2="7" />
      <line x1="2" y1="10" x2="12" y2="10" />
    </svg>
  )
}

function AppMenuButton({ locale, sections }: { locale: AppLocale; sections: ReadonlyArray<MenuSection> }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button data-menu-trigger onPointerDownCapture={captureMenuTextTarget} onFocus={captureMenuTextTarget}
          type="button"
          variant="ghost"
          size="icon"
          aria-label={translate(locale, 'menu.application')}
          className="h-full w-[38px] rounded-none text-foreground/70 hover:bg-foreground/10 hover:text-foreground"
          data-no-drag
        >
          <HamburgerIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent onCloseAutoFocus={event => { event.preventDefault(); restoreMenuTextTarget() }} align="start" sideOffset={0} className="min-w-[200px]">
        {sections.map((section) => (
          <DropdownMenuSub key={section.label}>
            <DropdownMenuSubTrigger>{section.label}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="min-w-[220px]">
              <MenuSectionItems section={section} />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function HorizontalMenuBar({ sections }: { sections: ReadonlyArray<MenuSection> }) {
  return (
    <div
      className="hidden h-full min-[760px]:flex"
      data-testid="desktop-horizontal-menu"
    >
      {sections.map((section) => (
        <DropdownMenu key={section.label} modal={false}>
          <DropdownMenuTrigger asChild>
            <Button data-menu-trigger onPointerDownCapture={captureMenuTextTarget} onFocus={captureMenuTextTarget}
              type="button"
              variant="ghost"
              size="sm"
              className="h-full rounded-none px-3 text-[13px] font-normal text-foreground/75 hover:bg-foreground/10 hover:text-foreground"
              data-no-drag
            >
              {section.label}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent onCloseAutoFocus={event => { event.preventDefault(); restoreMenuTextTarget() }} align="start" sideOffset={0} className="min-w-[220px]">
            <MenuSectionItems section={section} />
          </DropdownMenuContent>
        </DropdownMenu>
      ))}
    </div>
  )
}

export function LinuxMenuButton({ locale = 'en' }: { locale?: AppLocale } = {}) {
  const sections = getMenuSections(locale)

  return (
    <>
      <div className="min-[760px]:hidden">
        <AppMenuButton locale={locale} sections={sections} />
      </div>
      <HorizontalMenuBar sections={sections} />
    </>
  )
}
