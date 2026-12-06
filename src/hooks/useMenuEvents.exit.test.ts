import { afterEach, expect, it, vi } from 'vitest'
import { dispatchMenuEvent, type MenuEventHandlers } from './useMenuEvents'
import { setDocumentExitPending } from '../lib/documentExitGuard'
afterEach(() => setDocumentExitPending(false))
it('blocks native menu mutations while exit decisions are in progress', () => {
  const onSave = vi.fn()
  const handlers = { onSave } as unknown as MenuEventHandlers
  setDocumentExitPending(true)
  dispatchMenuEvent('file-save', handlers)
  expect(onSave).not.toHaveBeenCalled()
  setDocumentExitPending(false)
  dispatchMenuEvent('file-save', handlers)
  expect(onSave).toHaveBeenCalledTimes(1)
})
