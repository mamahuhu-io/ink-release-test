import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { FeedbackDialog } from './FeedbackDialog'
import { TooltipProvider } from './ui/tooltip'

vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))
vi.mock('../constants/feedback', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../constants/feedback')>()
  return {
    ...actual,
    CONTRIBUTION_PATHS: actual.CONTRIBUTION_PATHS.map((item) => ({ ...item, url: '' })),
    BUG_REPORT_PATH: { ...actual.BUG_REPORT_PATH, url: '' },
  }
})

afterEach(() => vi.unstubAllGlobals())

it('keeps local diagnostics available without advertising unconfigured services', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { userAgent: navigator.userAgent, clipboard: { writeText } })
  render(<TooltipProvider><FeedbackDialog open onClose={vi.fn()} buildNumber="ink-local" /></TooltipProvider>)

  expect(screen.queryByRole('button', { name: 'Check out Refactoring' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Open product board' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /copy diagnostics/i }))
  await waitFor(() => expect(writeText).toHaveBeenCalled())
})
