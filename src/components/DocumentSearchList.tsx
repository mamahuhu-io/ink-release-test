import { useRef, useEffect, type ComponentType, type MouseEvent, type PointerEvent, type SVGAttributes } from 'react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { scrollSelectedHTMLChildIntoView } from '../utils/domScroll'
import { detectIntentionalMouseMovement, type MouseMovementSnapshot } from '../utils/mouseMovement'
import { DocumentTitleIcon } from './DocumentTitleIcon'
import { WorkspaceInitialsBadge } from './WorkspaceInitialsBadge'
import type { WorkspaceIdentity } from '../types'

export interface DocumentSearchResultItem {
  title: string
  documentIcon?: string | null
  metadataType?: string
  typeColor?: string
  typeLightColor?: string
  TypeIcon?: ComponentType<SVGAttributes<SVGSVGElement>>
  workspace?: WorkspaceIdentity | null
}

interface DocumentSearchListProps<T extends DocumentSearchResultItem> {
  items: T[]
  selectedIndex: number
  getItemKey: (item: T, index: number) => string
  onItemClick: (item: T, index: number) => void
  onItemHover?: (index: number) => void
  activateOnMouseDown?: boolean
  emptyMessage?: string
  className?: string
}

interface DocumentSearchListItemProps<T extends DocumentSearchResultItem> {
  item: T
  index: number
  selected: boolean
  onItemClick: (item: T, index: number) => void
  onItemHover?: (index: number, event: MouseEvent<HTMLButtonElement>) => void
  activateOnMouseDown?: boolean
}

type SearchItemPressEvent = MouseEvent<HTMLButtonElement> | PointerEvent<HTMLButtonElement>

function useSearchItemActivation<T extends DocumentSearchResultItem>({
  item,
  index,
  onItemClick,
  activateOnMouseDown,
}: Pick<DocumentSearchListItemProps<T>, 'item' | 'index' | 'onItemClick' | 'activateOnMouseDown'>) {
  const pressActivatedRef = useRef(false)

  const activateItem = () => onItemClick(item, index)

  const clearPressActivation = () => {
    pressActivatedRef.current = false
  }

  const activateFromPress = (event: SearchItemPressEvent) => {
    event.preventDefault()
    if (!activateOnMouseDown) return

    event.stopPropagation()
    if (pressActivatedRef.current) return

    pressActivatedRef.current = true
    window.setTimeout(clearPressActivation, 0)
    activateItem()
  }

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (!activateOnMouseDown) {
      activateItem()
      return
    }

    event.preventDefault()
    event.stopPropagation()
  }

  return { activateFromPress, handleClick }
}

function DocumentSearchListItem<T extends DocumentSearchResultItem>({
  item,
  index,
  selected,
  onItemClick,
  onItemHover,
  activateOnMouseDown,
}: DocumentSearchListItemProps<T>) {
  const { activateFromPress, handleClick } = useSearchItemActivation({
    item,
    index,
    onItemClick,
    activateOnMouseDown,
  })

  return (
    <div
      className={cn(
        'flex cursor-pointer items-center justify-between gap-2 transition-colors',
        selected ? 'bg-accent' : 'hover:bg-secondary',
      )}
    >
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 border-0 bg-transparent px-3 py-1.5 text-left"
        onPointerDownCapture={activateFromPress}
        onMouseDownCapture={activateFromPress}
        onClick={handleClick}
        onMouseMove={(event) => onItemHover?.(index, event)}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-sm text-foreground">
          {item.TypeIcon && (
            <item.TypeIcon
              width={14}
              height={14}
              className="shrink-0"
              style={item.typeColor ? { color: item.typeColor } : undefined}
            />
          )}
          <DocumentTitleIcon icon={item.documentIcon} size={14} testId="document-search-item-icon" />
          <span className="truncate">{item.title}</span>
        </span>
        {(item.metadataType || item.workspace) && (
          <span className="ml-2 flex shrink-0 items-center gap-1.5">
            {item.metadataType && (
              <Badge
                variant="secondary"
                className="shrink-0 text-[11px]"
                style={
                  item.typeColor
                    ? {
                        color: item.typeColor,
                        backgroundColor: item.typeLightColor,
                      }
                    : undefined
                }
              >
                {item.metadataType}
              </Badge>
            )}
            <WorkspaceInitialsBadge workspace={item.workspace} testId="document-search-workspace-badge" />
          </span>
        )}
      </button>
    </div>
  )
}

export function DocumentSearchList<T extends DocumentSearchResultItem>(options: DocumentSearchListProps<T>) {
  const {
    items,
    selectedIndex,
    getItemKey,
    onItemClick,
    onItemHover,
    activateOnMouseDown,
    emptyMessage = 'No results',
    className,
  } = options
  const listRef = useRef<HTMLDivElement>(null)
  const lastMouseMoveRef = useRef<MouseMovementSnapshot | null>(null)

  const handleItemHover = (index: number, event: MouseEvent<HTMLButtonElement>) => {
    const decision = detectIntentionalMouseMovement(event.nativeEvent, lastMouseMoveRef.current)
    lastMouseMoveRef.current = decision.snapshot
    if (decision.moved) onItemHover?.(index)
  }

  useEffect(() => {
    scrollSelectedHTMLChildIntoView(listRef.current, selectedIndex)
  }, [selectedIndex])

  if (items.length === 0) {
    return (
      <div ref={listRef} className={cn('py-1', className)}>
        <div className="px-4 py-3 text-center text-[13px] text-muted-foreground">{emptyMessage}</div>
      </div>
    )
  }

  return (
    <div ref={listRef} className={cn('py-1', className)}>
      {items.map((item, i) => (
        <DocumentSearchListItem
          key={getItemKey(item, i)}
          item={item}
          index={i}
          selected={i === selectedIndex}
          onItemClick={onItemClick}
          onItemHover={handleItemHover}
          activateOnMouseDown={activateOnMouseDown}
        />
      ))}
    </div>
  )
}
