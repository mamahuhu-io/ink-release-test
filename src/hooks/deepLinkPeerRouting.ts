import type { DeepLinkDocumentRoot } from '../utils/deepLinks'

export interface PendingNavigation {
  absolutePath: string
  relativePath: string
  documentRoot: DeepLinkDocumentRoot
}

export interface PendingPeerRoute {
  cancel: () => void
}

export type DeepLinkRouteMessage =
  | {
      type: 'ink-deep-link-route-request'
      id: string
      request: PendingNavigation
    }
  | { type: 'ink-deep-link-route-claimed'; id: string }

const DEEP_LINK_ROUTE_CHANNEL = 'ink-deep-link-routing'
const DEEP_LINK_ROUTE_FALLBACK_MS = 250
let deepLinkRouteSequence = 0

export function createDeepLinkRouteChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null
  return new BroadcastChannel(DEEP_LINK_ROUTE_CHANNEL)
}

function deepLinkRouteId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  deepLinkRouteSequence += 1
  return `${Date.now().toString(36)}-${deepLinkRouteSequence.toString(36)}`
}

function isRouteClaimMessage(
  message: unknown,
  id: string,
): message is Extract<DeepLinkRouteMessage, { type: 'ink-deep-link-route-claimed' }> {
  if (!message || typeof message !== 'object') return false
  return Reflect.get(message, 'type') === 'ink-deep-link-route-claimed' && Reflect.get(message, 'id') === id
}

export function routeRequestFromMessage(
  message: unknown,
): Extract<DeepLinkRouteMessage, { type: 'ink-deep-link-route-request' }> | null {
  if (!message || typeof message !== 'object') return null
  if (Reflect.get(message, 'type') !== 'ink-deep-link-route-request') return null
  const id = Reflect.get(message, 'id')
  const request = Reflect.get(message, 'request')
  if (typeof id !== 'string' || !request || typeof request !== 'object') return null
  return {
    id,
    request: request as PendingNavigation,
    type: 'ink-deep-link-route-request',
  }
}

export function requestPeerDeepLinkRoute({
  onClaimed,
  onUnclaimed,
  request,
}: {
  onClaimed: () => void
  onUnclaimed: () => void
  request: PendingNavigation
}): PendingPeerRoute | null {
  const channel = createDeepLinkRouteChannel()
  if (!channel) {
    onUnclaimed()
    return null
  }

  const id = deepLinkRouteId()
  let settled = false
  const finish = (callback: () => void) => {
    if (settled) return
    settled = true
    window.clearTimeout(timer)
    channel.close()
    callback()
  }
  const timer = window.setTimeout(() => finish(onUnclaimed), DEEP_LINK_ROUTE_FALLBACK_MS)
  channel.onmessage = (event) => {
    if (isRouteClaimMessage(event.data, id)) finish(onClaimed)
  }
  channel.postMessage({
    type: 'ink-deep-link-route-request',
    id,
    request,
  } satisfies DeepLinkRouteMessage)

  return {
    cancel: () => finish(() => {}),
  }
}

export function navigationKey(request: PendingNavigation): string {
  return `${request.documentRoot.path}\n${request.relativePath}`
}

