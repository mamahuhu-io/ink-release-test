import type { ComponentProps } from 'react'
import { ContextMenu as Primitive } from 'radix-ui'
import { cn } from '@/lib/utils'

export function ContextMenu(props: ComponentProps<typeof Primitive.Root>) {
  return <Primitive.Root {...props} />
}
export function ContextMenuTrigger(props: ComponentProps<typeof Primitive.Trigger>) {
  return <Primitive.Trigger data-slot="context-menu-trigger" {...props} />
}
export function ContextMenuContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return <Primitive.Portal><Primitive.Content data-slot="context-menu-content" className={cn(
    'z-50 min-w-44 max-h-(--radix-context-menu-content-available-height) overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md', className,
  )} {...props} /></Primitive.Portal>
}
export function ContextMenuItem({ className, ...props }: ComponentProps<typeof Primitive.Item>) {
  return <Primitive.Item data-slot="context-menu-item" className={cn(
    'relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50', className,
  )} {...props} />
}
export function ContextMenuSeparator() {
  return <Primitive.Separator className="-mx-1 my-1 h-px bg-border" />
}
