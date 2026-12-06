import capability from '../../src-tauri/capabilities/default.json'
import mobileCapability from '../../src-tauri/capabilities/mobile.json'

const LINUX_WINDOW_CHROME_PERMISSIONS = [
  'core:window:allow-start-dragging',
  'core:window:allow-start-resize-dragging',
  'core:window:allow-minimize',
  'core:window:allow-toggle-maximize',
  'core:window:allow-close',
] as const
const DOCUMENT_PDF_EXPORT_PERMISSIONS = ['core:webview:allow-print'] as const
const AI_WORKSPACE_RESTORE_PERMISSIONS = [
  'core:window:allow-set-focus',
  'core:window:allow-show',
  'core:window:allow-unminimize',
] as const

describe('Tauri window-control permissions', () => {
  it.each([{ name: 'default', value: capability }, { name: 'mobile', value: mobileCapability }])('allows $name windows to finish a saved close request', ({ value }) => {
    expect(value.permissions).toContain('core:window:allow-destroy')
  })

  it('allows the APIs used by Linux custom window chrome', () => {
    expect(capability.permissions).toEqual(
      expect.arrayContaining([...LINUX_WINDOW_CHROME_PERMISSIONS]),
    )
  })

  it('allows the AI workspace pop-out window to use app APIs', () => {
    expect(capability.windows).toEqual(expect.arrayContaining(['main', 'ai-workspace', 'document-*']))
  })

  it('allows the AI workspace to restore and focus its existing window', () => {
    expect(capability.permissions).toEqual(
      expect.arrayContaining([...AI_WORKSPACE_RESTORE_PERMISSIONS]),
    )
  })

  it('allows note PDF export fallback to open the native print dialog', () => {
    expect(capability.permissions).toEqual(
      expect.arrayContaining([...DOCUMENT_PDF_EXPORT_PERMISSIONS]),
    )
  })
})
