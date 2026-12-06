/** A recent directory is a navigation entry, never a filesystem permission grant. */
export interface RecentFolder {
  path: string
  label: string
  available?: boolean
  shortLabel?: string | null
  color?: string | null
  icon?: string | null
}

/** Explicitly selected directory; selection, not a legacy mount flag, determines membership. */
export interface DocumentRoot {
  path: string
  label: string
  available?: boolean
  shortLabel?: string | null
  color?: string | null
  icon?: string | null
}
