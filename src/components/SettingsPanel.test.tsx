import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { SettingsPanel } from './SettingsPanel';
import type { Settings } from '../types';
const { trackEventMock, registerEscapeSurfaceMock, unregisterEscapeSurfaceMock } = vi.hoisted(() => ({
    trackEventMock: vi.fn(),
    registerEscapeSurfaceMock: vi.fn(),
    unregisterEscapeSurfaceMock: vi.fn(),
}));
vi.mock('../lib/telemetry', () => ({
    trackEvent: trackEventMock,
}));
vi.mock('../utils/macosDismissableEscapeSurface', () => ({
    registerMacosDismissableEscapeSurface: registerEscapeSurfaceMock,
}));
const emptySettings: Settings = {
    auto_pull_interval_minutes: null,
    git_enabled: null,
    git_path: null,
    git_provider: null,
    git_wsl_distro: null,
    autogit_enabled: null,
    autogit_use_ai_commit_messages: null,
    autogit_idle_threshold_seconds: null,
    autogit_inactive_threshold_seconds: null,
    telemetry_consent: null,
    crash_reporting_enabled: null,
    analytics_enabled: null,
    anonymous_id: null,
    release_channel: null,
    automatic_update_checks_enabled: null,
    theme_mode: null,
    ui_language: null,
    date_display_format: null,
    hide_gitignored_files: null,
    all_documents_show_pdfs: null,
    all_documents_show_images: null,
    all_documents_show_unsupported: null,
};
function installPointerCapturePolyfill() {
    if (!HTMLElement.prototype.hasPointerCapture) {
        HTMLElement.prototype.hasPointerCapture = () => false;
    }
    if (!HTMLElement.prototype.setPointerCapture) {
        HTMLElement.prototype.setPointerCapture = () => { };
    }
    if (!HTMLElement.prototype.releasePointerCapture) {
        HTMLElement.prototype.releasePointerCapture = () => { };
    }
}
function createStorageMock(): Storage {
    const values = new Map<string, string>();
    return {
        get length() { return values.size; },
        clear: vi.fn(() => { values.clear(); }),
        getItem: vi.fn((key: string) => values.get(key) ?? null),
        key: vi.fn((index: number) => Array.from(values.keys()).at(index) ?? null),
        removeItem: vi.fn((key: string) => { values.delete(key); }),
        setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
    };
}
function installMatchMedia(matches = false) {
    Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: vi.fn((query: string) => ({
            matches,
            media: query,
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(() => true),
        })),
    });
}
describe("SettingsPanel dialog", () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    const localStorageMock = createStorageMock();
    beforeEach(() => {
        vi.clearAllMocks();
        trackEventMock.mockClear();
        Object.defineProperty(window, 'localStorage', { value: localStorageMock, configurable: true });
        installMatchMedia(false);
        window.localStorage.clear();
        document.documentElement.removeAttribute('data-theme');
        document.documentElement.classList.remove('dark');
        installPointerCapturePolyfill();
    });
    it('keeps the document settings surface independent of retired workspace and organization flags', () => {
        render(<SettingsPanel open settings={{ ...emptySettings, multi_workspace_enabled: true }} onSave={onSave} onClose={onClose}/>);
        expect(screen.getByRole('button', { name: 'Appearance', exact: true })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Telemetry', exact: true })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Vaults', exact: true })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Content', exact: true })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Workflow', exact: true })).not.toBeInTheDocument();
        expect(screen.queryByRole('switch', { name: 'Use multiple vaults at the same time' })).not.toBeInTheDocument();
        expect(screen.queryByRole('switch', { name: 'Organize notes explicitly' })).not.toBeInTheDocument();
    });
    it('registers only while the Settings surface is visible', () => {
        registerEscapeSurfaceMock.mockReturnValue(unregisterEscapeSurfaceMock);
        const view = render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        expect(registerEscapeSurfaceMock).toHaveBeenCalledOnce();
        view.rerender(<SettingsPanel open={false} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        expect(unregisterEscapeSurfaceMock).toHaveBeenCalledOnce();
    });
    it('renders nothing when not open', () => {
        const { container } = render(<SettingsPanel open={false} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        expect(container).toBeEmptyDOMElement();
    });
    it('renders modal when open', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        expect(screen.getByText('Settings')).toBeInTheDocument();
        expect(screen.getAllByText('Sync & Updates').length).toBeGreaterThan(0);
    });
    it('calls onSave with stable defaults on save', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        fireEvent.click(screen.getByTestId('settings-save'));
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
            auto_pull_interval_minutes: 5,
            autogit_enabled: false,
            autogit_idle_threshold_seconds: 90,
            autogit_inactive_threshold_seconds: 30,
            release_channel: null,
            automatic_update_checks_enabled: null,
            theme_mode: 'light',
            date_display_format: 'friendly',
            document_width_mode: 'normal',
            hide_gitignored_files: true,
            all_documents_show_pdfs: false,
            all_documents_show_images: false,
            all_documents_show_unsupported: false,
            multi_workspace_enabled: false,
        }));
        const saved = onSave.mock.calls.at(-1)?.[0];
        expect(saved).not.toHaveProperty('sidebar_type_pluralization_enabled');
        expect(saved).not.toHaveProperty('initial_h1_auto_rename_enabled');
        expect(onClose).toHaveBeenCalled();
    });
    it('calls onClose when Cancel is clicked', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        fireEvent.click(screen.getByText('Cancel'));
        expect(onClose).toHaveBeenCalled();
    });
    it('calls onClose when close button is clicked', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        fireEvent.click(screen.getByTitle('Close settings'));
        expect(onClose).toHaveBeenCalled();
    });
    it('calls onClose on Escape key', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        fireEvent.keyDown(screen.getByTestId('settings-panel'), { key: 'Escape' });
        expect(onClose).toHaveBeenCalled();
    });
    it('saves on Cmd+Enter', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        fireEvent.keyDown(screen.getByTestId('settings-panel'), { key: 'Enter', metaKey: true });
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
            auto_pull_interval_minutes: 5,
        }));
    });
    it('calls onClose when clicking backdrop', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        fireEvent.click(screen.getByTestId('settings-panel'));
        expect(onClose).toHaveBeenCalled();
    });
    it('shows keyboard shortcut hint in footer', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        expect(screen.getByText(/to open settings/)).toBeInTheDocument();
    });
    it('keeps Tab focus inside the settings panel', () => {
        render(<>
        <button type="button" data-testid="background-action">Background</button>
        <SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>
      </>);
        const backgroundAction = screen.getByTestId('background-action');
        const closeButton = screen.getByTitle('Close settings');
        const saveButton = screen.getByTestId('settings-save');
        backgroundAction.focus();
        fireEvent.keyDown(document, { key: 'Tab' });
        expect(closeButton).toHaveFocus();
        fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
        expect(saveButton).toHaveFocus();
        fireEvent.keyDown(document, { key: 'Tab' });
        expect(closeButton).toHaveFocus();
    });
    it('does not trap focus away from a portaled settings dropdown', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        act(() => {
            fireEvent.pointerDown(screen.getByTestId('settings-default-ai-agent'), { button: 0, pointerType: 'mouse' });
        });
        const option = screen.getByRole('option', { name: /Codex/i });
        act(() => {
            option.focus();
        });
        const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
        act(() => {
            document.dispatchEvent(event);
        });
        expect(event.defaultPrevented).toBe(false);
        expect(screen.getByTitle('Close settings')).not.toHaveFocus();
        expect(screen.getByTestId('settings-save')).not.toHaveFocus();
    });
    describe('Privacy & Telemetry section', () => {
        it('renders crash reporting and analytics toggles', () => {
            render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
            expect(screen.getByTestId('settings-crash-reporting')).toBeInTheDocument();
            expect(screen.getByTestId('settings-analytics')).toBeInTheDocument();
        });
        it('toggles reflect initial settings state', () => {
            const withTelemetry: Settings = {
                ...emptySettings,
                telemetry_consent: true,
                crash_reporting_enabled: true,
                analytics_enabled: false,
                anonymous_id: 'test-uuid',
            };
            render(<SettingsPanel open={true} settings={withTelemetry} onSave={onSave} onClose={onClose}/>);
            const crashCheckbox = within(screen.getByTestId('settings-crash-reporting')).getByRole('checkbox');
            const analyticsCheckbox = within(screen.getByTestId('settings-analytics')).getByRole('checkbox');
            expect(crashCheckbox).toHaveAttribute('aria-checked', 'true');
            expect(analyticsCheckbox).toHaveAttribute('aria-checked', 'false');
        });
        it('saves telemetry settings when toggled and saved', () => {
            render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
            fireEvent.click(within(screen.getByTestId('settings-crash-reporting')).getByRole('checkbox'));
            fireEvent.click(screen.getByTestId('settings-save'));
            expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
                crash_reporting_enabled: true,
                analytics_enabled: false,
            }));
        });
    });
});
