import { useMemo } from 'react'
import type { DocumentRoot, RecentFolder } from '../models/documentRoots'

/** Only the selected directory is indexed; external documents have exact-file access. */
export function useDocumentRoots(scope: string, registered: readonly RecentFolder[]) {
  const paths = useMemo(() => scope ? [scope] : [], [scope])
  const folders = useMemo<DocumentRoot[]>(() => paths.map(path => {
    const folder = registered.find(candidate => candidate.path === path)
    return {
      path,
      label: folder?.label ?? path.split('/').pop() ?? path,
      available: folder?.available,
      shortLabel: folder?.shortLabel,
      color: folder?.color,
      icon: folder?.icon,
    }
  }), [paths, registered])
  return { paths, folders }
}
