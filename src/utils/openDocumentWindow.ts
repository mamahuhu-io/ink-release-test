import { isTauri } from '../mock-tauri/index'
import { shouldUseCustomWindowChrome } from './platform'
import { rememberDocumentWindowParams } from './windowMode'

const MACOS_TRAFFIC_LIGHT_POSITION = { x: 18, y: 24 } as const
const APP_ORIGIN_PROTOCOLS = new Set(['http:', 'https:'])

export function buildDocumentWindowUrl(filePath: string, documentRootPath: string, documentTitle: string, windowLabel?: string): string {
  const params = new URLSearchParams({
    window: "document",
    path: filePath,
    documentRootPath,
    title: documentTitle,
  })

  if (windowLabel) {
    params.set('windowLabel', windowLabel)
  }

  return `/?${params.toString()}`
}

function resolveDocumentWindowUrlForRuntime(route: string): string {
  if (!APP_ORIGIN_PROTOCOLS.has(window.location.protocol)) return route

  return new URL(route, window.location.origin).toString()
}

export function buildRuntimeDocumentWindowUrl(
  filePath: string,
  documentRootPath: string,
  documentTitle: string,
  windowLabel?: string,
): string {
  return resolveDocumentWindowUrlForRuntime(buildDocumentWindowUrl(filePath, documentRootPath, documentTitle, windowLabel))
}

/**
 * Opens a document in a new Tauri window that starts in an editor-only layout.
 * In browser mode (non-Tauri), this is a no-op.
 */
export async function openDocumentInNewWindow(filePath: string, documentRootPath: string, documentTitle: string): Promise<void> {
  if (!isTauri()) return

  const { LogicalPosition } = await import('@tauri-apps/api/dpi')
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
  const label = `document-${Date.now()}`
  rememberDocumentWindowParams(label, { filePath, documentRootPath, documentTitle })

  new WebviewWindow(label, {
    url: buildRuntimeDocumentWindowUrl(filePath, documentRootPath, documentTitle, label),
    title: documentTitle,
    width: 800,
    height: 700,
    resizable: true,
    titleBarStyle: 'overlay',
    trafficLightPosition: new LogicalPosition(MACOS_TRAFFIC_LIGHT_POSITION.x, MACOS_TRAFFIC_LIGHT_POSITION.y),
    hiddenTitle: true,
    decorations: !shouldUseCustomWindowChrome(),
  })
}
