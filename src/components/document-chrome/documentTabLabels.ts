import type { Tab } from '../../hooks/useTabManagement'

function parentParts(path: string): string[] {
  return path.replaceAll('\\', '/').split('/').slice(0, -1).filter(Boolean)
}

/** Include only the shortest directory suffix needed to distinguish equal names. */
export function documentTabDirectory(tab: Tab, tabs: Tab[]): string {
  const peers = tabs.filter(other => other.entry.filename === tab.entry.filename && other.entry.path !== tab.entry.path)
  if (!peers.length) return ''
  const parts = parentParts(tab.entry.path)
  for (let depth = 1; depth <= parts.length; depth++) {
    const suffix = parts.slice(-depth).join('/')
    if (peers.every(peer => parentParts(peer.entry.path).slice(-depth).join('/') !== suffix)) return suffix
  }
  return parts.join('/') || '/'
}
