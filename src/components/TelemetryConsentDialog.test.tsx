import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TelemetryConsentDialog } from './TelemetryConsentDialog'

const dragRegionMouseDown = vi.fn()

vi.mock('../hooks/useDragRegion', () => ({
  useDragRegion: () => ({ onMouseDown: dragRegionMouseDown }),
}))

describe('TelemetryConsentDialog', () => {
  const successfulChoice = () => Promise.resolve(true)

  it('renders the consent dialog', () => {
    render(<TelemetryConsentDialog onAccept={successfulChoice} onDecline={successfulChoice} />)
    expect(screen.getByText('Help improve Ink')).toBeDefined()
    expect(screen.getByText(/anonymous crash reports/i)).toBeDefined()
  })

  it.each([
    { locale: 'zh-CN', title: '帮助改进 Ink', decline: '不用了', accept: '允许发送匿名报告' },
    { locale: 'fr-FR', title: 'Aidez-nous à améliorer Ink', decline: 'Non merci', accept: 'Autoriser les rapports anonymes' },
  ] as const)('localizes the title and both choices in $locale', ({ locale, title, decline, accept }) => {
    render(<TelemetryConsentDialog locale={locale} onAccept={successfulChoice} onDecline={successfulChoice} />)

    expect(screen.getByRole('heading', { name: title })).toBeVisible()
    expect(screen.getByRole('button', { name: decline })).toBeVisible()
    expect(screen.getByRole('button', { name: accept })).toBeVisible()
  })

  it('calls onAccept when Allow button is clicked', () => {
    const onAccept = vi.fn().mockResolvedValue(true)
    render(<TelemetryConsentDialog onAccept={onAccept} onDecline={successfulChoice} />)
    fireEvent.click(screen.getByTestId('telemetry-accept'))
    expect(onAccept).toHaveBeenCalledOnce()
  })

  it('calls onDecline when No thanks button is clicked', () => {
    const onDecline = vi.fn().mockResolvedValue(true)
    render(<TelemetryConsentDialog onAccept={successfulChoice} onDecline={onDecline} />)
    fireEvent.click(screen.getByTestId('telemetry-decline'))
    expect(onDecline).toHaveBeenCalledOnce()
  })

  it('shows a details section explaining what data is shared', () => {
    render(<TelemetryConsentDialog onAccept={successfulChoice} onDecline={successfulChoice} />)
    expect(screen.getByText(/no document content, document titles/i)).toBeDefined()
  })

  it('focuses the first action for keyboard users', () => {
    render(<TelemetryConsentDialog onAccept={successfulChoice} onDecline={successfulChoice} />)
    expect(screen.getByTestId('telemetry-decline')).toHaveFocus()
  })

  it('uses the surrounding surface as a drag region and excludes the dialog card', () => {
    render(<TelemetryConsentDialog onAccept={successfulChoice} onDecline={successfulChoice} />)

    const shell = screen.getByTestId('telemetry-consent-shell')
    fireEvent.mouseDown(shell)

    expect(dragRegionMouseDown).toHaveBeenCalledOnce()
    expect(shell.querySelector('[data-no-drag]')).not.toBeNull()
  })

  it('shows an actionable error and restores both actions when saving fails', async () => {
    const onDecline = vi.fn().mockResolvedValue(false)
    render(<TelemetryConsentDialog onAccept={successfulChoice} onDecline={onDecline} />)

    fireEvent.click(screen.getByTestId('telemetry-decline'))

    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn.t save this choice/i)
    expect(screen.getByTestId('telemetry-decline')).toBeEnabled()
    expect(screen.getByTestId('telemetry-accept')).toBeEnabled()
  })
  it('uses the selected language for both content explanations', () => {
    const { rerender } = render(<TelemetryConsentDialog onAccept={successfulChoice} onDecline={successfulChoice} locale="en" />)
    expect(screen.getByText(/No document content, no personal data, no tracking/)).toBeInTheDocument()
    rerender(<TelemetryConsentDialog onAccept={successfulChoice} onDecline={successfulChoice} locale="zh-CN" />)
    expect(screen.getByText('不包含文档内容、文档标题或文件路径')).toBeInTheDocument()
    expect(screen.getByText(/不包含文档内容、个人数据，也不进行跟踪/)).toBeInTheDocument()
  })

})
