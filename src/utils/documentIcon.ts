import type { ComponentType } from 'react'
import type { IconProps } from './iconRegistry'
import { isEmoji } from './emoji'
import { findIcon } from './iconRegistry'
import type { SVGAttributes } from 'react'
import { Wrench, Flask, Target, ArrowsClockwise, Users, CalendarBlank, Tag, StackSimple, FileText } from '@phosphor-icons/react'
import { resolveIcon } from './iconRegistry'
export type ResolvedDocumentIcon =
  | { kind: 'none' }
  | { kind: 'emoji'; value: string }
  | { kind: 'image'; src: string }
  | { kind: 'phosphor'; Icon: ComponentType<IconProps> }

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function hasDocumentIconValue(icon: string | null | undefined): icon is string {
  return typeof icon === 'string' && icon.trim().length > 0
}

export function resolveDocumentIcon(icon: string | null | undefined): ResolvedDocumentIcon {
  if (!hasDocumentIconValue(icon)) return { kind: 'none' }

  const trimmed = icon.trim()
  if (isEmoji(trimmed)) return { kind: 'emoji', value: trimmed }
  if (isHttpUrl(trimmed)) return { kind: 'image', src: trimmed }

  const Icon = findIcon(trimmed)
  if (Icon) return { kind: 'phosphor', Icon }

  return { kind: 'none' }
}


let cachedTypeIcons: Record<string, ComponentType<SVGAttributes<SVGSVGElement>>> | undefined

function typeIcons() {
  if (!cachedTypeIcons) cachedTypeIcons = {
  Project: Wrench,
  Experiment: Flask,
  Responsibility: Target,
  Procedure: ArrowsClockwise,
  Person: Users,
  Event: CalendarBlank,
  Topic: Tag,
  Type: StackSimple,
}
  return cachedTypeIcons
}


export function getTypeIcon(
  isA: string | null,
  customIcon?: string | null,
): ComponentType<SVGAttributes<SVGSVGElement>> {
  if (customIcon) return resolveIcon(customIcon)
  return (
    (isA && (Reflect.get(typeIcons(), isA) as ComponentType<SVGAttributes<SVGSVGElement>> | undefined)) || FileText
  )
}
