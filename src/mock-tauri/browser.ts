/**
 * Mock Tauri invoke for browser testing.
 * When running outside Tauri (e.g. in Chrome via localhost:5173),
 * this provides realistic test data so the UI can be verified visually.
 */

import { MOCK_CONTENT } from './mock-content'
import { mockHandlers, addMockEntry, updateMockContent, trackMockChange } from './mock-handlers'
import { tryDocumentApi } from './document-api'

export { addMockEntry, updateMockContent, trackMockChange }

type MockHandler = (args?: unknown) => unknown

function registerMockHandlers(): Record<string, MockHandler> {
  return Object.fromEntries(
    Object.entries(mockHandlers).map(([command, handler]) => [
      command,
      (args?: unknown) => Reflect.apply(handler, undefined, [args]),
    ]),
  )
}

const registeredMockHandlers = registerMockHandlers()

// Initialize window globals for browser testing and Playwright overrides
if (typeof window !== 'undefined') {
  Object.assign(MOCK_CONTENT, window.__mockContent)
  window.__mockContent = MOCK_CONTENT
  window.__mockHandlers = { ...registeredMockHandlers, ...window.__mockHandlers }
}

function resolveMockHandler(command: string) {
  const windowHandler = typeof window === 'undefined' || !window.__mockHandlers
    ? undefined
    : Reflect.get(window.__mockHandlers, command) as MockHandler | undefined
  return windowHandler ?? Reflect.get(registeredMockHandlers, command) as MockHandler | undefined
}

export async function mockInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const documentResult = await tryDocumentApi<T>(cmd, args)
  if (documentResult !== undefined) return documentResult

  const handler = resolveMockHandler(cmd)
  if (handler) {
    await new Promise((r) => setTimeout(r, 100))
    return handler(args) as T
  }
  throw new Error(`No mock handler for command: ${cmd}`)
}
