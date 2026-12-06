import { Box, type Editor, type TLEventInfo } from 'tldraw'
import {
  isWhiteboardPlatformPermissionRejection,
  retainWhiteboardPlatformPermissionGuard,
} from '../utils/whiteboardPlatformPermissionRejection'

const TLDRAW_UI_ICON_SELECTOR = '.tlui-icon'
const WEBKIT_MASK_PROPERTY = '-webkit-mask'

interface RuntimeEditor {
  getContainer: Editor['getContainer']
  getIsFocused: Editor['getIsFocused']
  focus: (options: { focusContainer: boolean }) => unknown
  updateViewportScreenBounds: (...args: Parameters<Editor['updateViewportScreenBounds']>) => unknown
  dispatch: (info: TLEventInfo) => unknown
}

interface WhiteboardRuntimeGuardOptions {
  onPlatformPermissionDenied: () => void
}

function installTldrawPlatformPermissionGuard({ onPlatformPermissionDenied }: WhiteboardRuntimeGuardOptions): () => void {
  const releaseWhiteboardPermissionGuard = retainWhiteboardPlatformPermissionGuard()
  const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    if (!isWhiteboardPlatformPermissionRejection(event.reason)) return
    event.preventDefault()
    onPlatformPermissionDenied()
  }

  // Sentry installs its global rejection handler during app startup, before tldraw mounts.
  window.addEventListener('unhandledrejection', handleUnhandledRejection, true)
  return () => {
    window.removeEventListener('unhandledrejection', handleUnhandledRejection, true)
    releaseWhiteboardPermissionGuard()
  }
}

function documentZoom(): number {
  const inlineZoom = document.documentElement.style.getPropertyValue('zoom')
  const computedZoom = getComputedStyle(document.documentElement).zoom
  const zoom = inlineZoom || computedZoom
  const parsed = Number.parseFloat(zoom)
  if (!Number.isFinite(parsed) || parsed <= 0) return 1
  return zoom.endsWith('%') ? parsed / 100 : parsed
}

function viewportBounds(screenBounds: Box | HTMLElement): Box | HTMLElement {
  if (screenBounds instanceof Box) return screenBounds

  const zoom = documentZoom()
  if (zoom === 1) return screenBounds

  const rect = screenBounds.getBoundingClientRect()
  return new Box(
    (rect.left || rect.x) / zoom,
    (rect.top || rect.y) / zoom,
    Math.max(rect.width / zoom, 1),
    Math.max(rect.height / zoom, 1),
  )
}

function zoomAdjustedPoint<T extends { x: number; y: number; z?: number }>(point: T, zoom: number): T {
  return {
    ...point,
    x: point.x / zoom,
    y: point.y / zoom,
  }
}

function zoomAdjustedEvent(info: TLEventInfo): TLEventInfo {
  const zoom = documentZoom()
  if (zoom === 1) return info

  switch (info.type) {
    case 'click':
    case 'pinch':
    case 'pointer':
    case 'wheel':
      return {
        ...info,
        point: zoomAdjustedPoint(info.point, zoom),
      } as TLEventInfo
    default:
      return info
  }
}

function installPointerFocus(editor: RuntimeEditor): () => void {
  const container = editor.getContainer()
  const focusOnPointerDown = () => {
    if (!editor.getIsFocused()) editor.focus({ focusContainer: false })
    if (!container.contains(document.activeElement)) {
      container.focus({ preventScroll: true })
    }
  }
  container.addEventListener('pointerdown', focusOnPointerDown, true)
  return () => container.removeEventListener('pointerdown', focusOnPointerDown, true)
}

function installZoomAwareViewport(editor: RuntimeEditor): () => void {
  const updateViewportScreenBounds = editor.updateViewportScreenBounds.bind(editor)
  const updateViewport: RuntimeEditor['updateViewportScreenBounds'] = (screenBounds, center) =>
    updateViewportScreenBounds(viewportBounds(screenBounds), center)
  const dispatch = editor.dispatch.bind(editor)
  const animationFrameIds: number[] = []
  const timeoutIds: number[] = []

  editor.updateViewportScreenBounds = updateViewport
  editor.dispatch = (info: TLEventInfo) => dispatch(zoomAdjustedEvent(info))

  const updateCurrentCanvas = () => {
    const canvas = editor.getContainer().querySelector<HTMLElement>('.tl-canvas')
    if (canvas) updateViewport(canvas)
  }

  const scheduleViewportUpdate = () => {
    updateCurrentCanvas()
    animationFrameIds.push(window.requestAnimationFrame(updateCurrentCanvas))
    timeoutIds.push(window.setTimeout(updateCurrentCanvas, 150))
  }

  const updateScrolledCanvas = (event: Event) => {
    const target = event.target
    if (target === event.currentTarget || target === document
      || (target instanceof Element && target.contains(editor.getContainer()))) {
      updateCurrentCanvas()
    }
  }

  scheduleViewportUpdate()
  window.addEventListener('ink:zoom-change', scheduleViewportUpdate)
  window.addEventListener('scroll', updateScrolledCanvas, true)
  const cleanupPointerFocus = installPointerFocus(editor)

  return () => {
    cleanupPointerFocus()
    window.removeEventListener('scroll', updateScrolledCanvas, true)
    window.removeEventListener('ink:zoom-change', scheduleViewportUpdate)
    animationFrameIds.forEach((id) => {
      window.cancelAnimationFrame(id)
    })
    timeoutIds.forEach((id) => {
      window.clearTimeout(id)
    })
    editor.updateViewportScreenBounds = updateViewportScreenBounds
    editor.dispatch = dispatch
  }
}

function syncTldrawIconWebkitMask(icon: HTMLElement): void {
  const mask = icon.style.getPropertyValue('mask').trim()
  if (!mask) {
    icon.style.removeProperty(WEBKIT_MASK_PROPERTY)
    return
  }

  if (icon.style.getPropertyValue(WEBKIT_MASK_PROPERTY).trim() === mask) return
  icon.style.setProperty(WEBKIT_MASK_PROPERTY, mask)
}

function syncTldrawIconWebkitMasks(root: HTMLElement): void {
  if (root.matches(TLDRAW_UI_ICON_SELECTOR)) {
    syncTldrawIconWebkitMask(root)
  }

  for (const icon of root.querySelectorAll<HTMLElement>(TLDRAW_UI_ICON_SELECTOR)) {
    syncTldrawIconWebkitMask(icon)
  }
}

function syncAddedTldrawIconMasks(node: Node): void {
  if (!(node instanceof HTMLElement)) return
  syncTldrawIconWebkitMasks(node)
}

function installTldrawWebkitIconMaskBridge(container: HTMLElement): () => void {
  syncTldrawIconWebkitMasks(container)

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'attributes' && mutation.target instanceof HTMLElement) {
        syncTldrawIconWebkitMasks(mutation.target)
        continue
      }

      mutation.addedNodes.forEach(syncAddedTldrawIconMasks)
    }
  })

  observer.observe(container, {
    attributeFilter: ['class', 'style'],
    attributes: true,
    childList: true,
    subtree: true,
  })

  return () => {
    observer.disconnect()
  }
}

export function installWhiteboardRuntimeGuards(editor: RuntimeEditor, options: WhiteboardRuntimeGuardOptions): () => void {
  const cleanupZoomAwareViewport = installZoomAwareViewport(editor)
  const cleanupWebkitIconMaskBridge = installTldrawWebkitIconMaskBridge(editor.getContainer())
  const cleanupPlatformPermissionGuard = installTldrawPlatformPermissionGuard(options)

  return () => {
    cleanupPlatformPermissionGuard()
    cleanupWebkitIconMaskBridge()
    cleanupZoomAwareViewport()
  }
}

