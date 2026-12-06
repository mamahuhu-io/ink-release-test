import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SettingsPanel } from './SettingsPanel';
import type { Settings } from '../types';
import { THEME_MODE_STORAGE_KEY } from '../lib/themeMode';
const { trackEventMock, registerEscapeSurfaceMock } = vi.hoisted(() => ({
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
describe("SettingsPanel appearance", () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    const localStorageMock = createStorageMock();
    function renderOpenSettings(settings: Settings = emptySettings) {
        return render(<SettingsPanel open={true} settings={settings} onSave={onSave} onClose={onClose}/>);
    }
    function saveSettingsPanel() {
        fireEvent.click(screen.getByTestId('settings-save'));
    }
    function expectSettingsSaved(partial: Partial<Settings>) {
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining(partial));
    }
    function selectThemeMode(label: string) {
        fireEvent.click(screen.getByRole('radio', { name: label }));
    }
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
    it('updates the draft language when stored settings finish loading', () => {
        const { rerender } = render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        rerender(<SettingsPanel open={true} settings={{ ...emptySettings, ui_language: 'zh-CN' }} onSave={onSave} onClose={onClose}/>);
        expect(screen.getByText('设置')).toBeInTheDocument();
        expect(screen.queryByText('Settings')).not.toBeInTheDocument();
    }, 10000);
    it('defaults the color mode control to light', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        expect(screen.getByTestId('settings-theme-mode')).toBeInTheDocument();
        expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true');
        expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'false');
        expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'false');
    });
    it('defaults the language selector to system language', () => {
        render(<SettingsPanel open={true} settings={emptySettings} locale="en" systemLocale="zh-CN" onSave={onSave} onClose={onClose}/>);
        expect(screen.getByTestId('settings-ui-language')).toHaveAttribute('data-value', 'system');
        expect(screen.getByText('系统（简体中文）')).toBeInTheDocument();
    });
    it('keeps the language selector keyboard accessible', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        const trigger = screen.getByTestId('settings-ui-language');
        trigger.focus();
        fireEvent.keyDown(trigger, { key: 'ArrowDown', code: 'ArrowDown' });
        expect(screen.getByRole('option', { name: 'Simplified Chinese' })).toBeInTheDocument();
    });
    it('saves the selected UI language and updates visible settings text', () => {
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        fireEvent.pointerDown(screen.getByTestId('settings-ui-language'), { button: 0, pointerType: 'mouse' });
        fireEvent.click(screen.getByRole('option', { name: 'Simplified Chinese' }));
        expect(screen.getByText('设置')).toBeInTheDocument();
        fireEvent.click(screen.getByTestId('settings-save'));
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
            ui_language: 'zh-CN',
        }));
    });
    it('uses the stored color mode mirror when settings have no saved mode', () => {
        window.localStorage.setItem(THEME_MODE_STORAGE_KEY, 'dark');
        render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
        expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
    });
    it('saves the selected dark color mode', () => {
        renderOpenSettings();
        selectThemeMode('Dark');
        saveSettingsPanel();
        expectSettingsSaved({
            theme_mode: 'dark',
        });
    });
    it('applies the selected dark color mode immediately while settings stays open', () => {
        renderOpenSettings();
        selectThemeMode('Dark');
        expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
        expect(document.documentElement).toHaveClass('dark');
        expect(window.localStorage.getItem(THEME_MODE_STORAGE_KEY)).toBe('dark');
        expectSettingsSaved({
            theme_mode: 'dark',
        });
    });
    it('saves system color mode while applying the current OS appearance immediately', () => {
        installMatchMedia(true);
        renderOpenSettings();
        selectThemeMode('System');
        saveSettingsPanel();
        expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
        expect(document.documentElement).toHaveClass('dark');
        expect(window.localStorage.getItem(THEME_MODE_STORAGE_KEY)).toBe('system');
        expectSettingsSaved({
            theme_mode: 'system',
        });
    });
    it('preserves a saved dark color mode until changed', () => {
        render(<SettingsPanel open={true} settings={{ ...emptySettings, theme_mode: 'dark' }} onSave={onSave} onClose={onClose}/>);
        expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
        fireEvent.click(screen.getByTestId('settings-save'));
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
            theme_mode: 'dark',
        }));
    });
});
