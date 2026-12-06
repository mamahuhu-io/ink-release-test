import { Warning as AlertTriangle } from '@phosphor-icons/react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { ActionTooltip, type ActionTooltipCopy } from '@/components/ui/action-tooltip'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { ICON_STYLE, SEP_STYLE } from './styles'

type StatusBarActionInput = {
  copy: ActionTooltipCopy
  children: ReactNode
  onClick?: () => void
  testId?: string
  ariaLabel?: string
  className?: string
  style?: CSSProperties
  disabled?: boolean
  busy?: boolean
  compact?: boolean
}

type StatusBarSeparatorInput = { show?: boolean }

type CompactStatusActionBadgeInput = {
  showSeparator: boolean
  copyLabel: string
  onClick?: () => void
  testId: string
  className?: string
  compact: boolean
  icon: ReactNode
  label: ReactNode
  trailingWarning?: boolean
}



function handleStatusBarActionKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, onClick?: () => void) {
  if (!onClick) return
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  onClick()
}

function statusBarActionClassName({ compact, disabled, className }: Pick<StatusBarActionInput, 'compact' | 'disabled' | 'className'>) {
  return cn(
          'h-auto gap-1 rounded-sm px-1 py-0.5 text-[12px] font-medium text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground',
          compact && 'h-6 gap-0.5 px-0.5',
          disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent hover:text-muted-foreground',
          className,
        )
}

export function StatusBarAction(options: StatusBarActionInput) {
  const {
    copy,
    children,
    onClick,
    testId,
    ariaLabel,
    className,
    style,
    disabled = false,
    busy = false,
    compact = false,
  } = options
  const action = disabled ? undefined : onClick
  return (
    <ActionTooltip copy={copy} side="top">
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className={statusBarActionClassName({ compact, disabled, className })}
        style={style}
        onClick={action}
        onKeyDown={(event) => handleStatusBarActionKeyDown(event, action)}
        aria-label={ariaLabel ?? copy.label}
        aria-busy={busy || undefined}
        aria-disabled={disabled || undefined}
        data-testid={testId}
      >
        {children}
      </Button>
    </ActionTooltip>
  )
}

export function StatusBarSeparator({ show = true }: StatusBarSeparatorInput) {
  if (!show) return null
  return <span style={SEP_STYLE}>|</span>
}

export function CompactStatusActionBadge(options: CompactStatusActionBadgeInput) {
  const {
    showSeparator,
    copyLabel,
    onClick,
    testId,
    className,
    compact,
    icon,
    label,
    trailingWarning = false,
  } = options
  return (
    <>
      <StatusBarSeparator show={showSeparator} />
      <StatusBarAction
        copy={{ label: copyLabel }}
        onClick={onClick}
        testId={testId}
        className={className}
        compact={compact}
      >
        <span style={ICON_STYLE}>
          {icon}
          {compact ? null : label}
          {trailingWarning && <AlertTriangle size={10} style={{ marginLeft: 2 }} />}
        </span>
      </StatusBarAction>
    </>
  )
}




