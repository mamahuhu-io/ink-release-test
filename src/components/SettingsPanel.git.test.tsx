import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SettingsPanel } from './SettingsPanel';
import type { Settings } from '../types';
import { translate } from '../lib/i18n';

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

function expectAutoGitControlsDisabled() {
    expect(screen.getByRole('switch', { name: 'Enable AutoGit' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Use AI for AutoGit commit messages' })).toBeDisabled();
    expect(screen.getByTestId('settings-autogit-idle-threshold')).toBeDisabled();
    expect(screen.getByTestId('settings-autogit-inactive-threshold')).toBeDisabled();
}

describe("SettingsPanel git", () => {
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

it('defaults AutoGit to off with recommended thresholds', () => {
    render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
    expect(screen.getAllByText('Git')).not.toHaveLength(0);
    expect(screen.getByRole('switch', { name: 'Enable Git features' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Enable AutoGit' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('settings-autogit-idle-threshold')).toHaveValue(90);
    expect(screen.getByTestId('settings-autogit-inactive-threshold')).toHaveValue(30);
});

it('defaults the Git provider selector to native Git', () => {
    renderOpenSettings();
    expect(screen.getByTestId('settings-git-provider')).toHaveAttribute('data-value', 'native');
    expect(screen.queryByTestId('settings-git-wsl-distro')).not.toBeInTheDocument();
});

it('saves an explicit WSL Git provider and distribution', async () => {
    renderOpenSettings();
    fireEvent.pointerDown(screen.getByTestId('settings-git-provider'), { button: 0, pointerType: 'mouse' });
    fireEvent.click(screen.getByRole('option', { name: 'WSL2 Git' }));
    await waitFor(() => {
        expect(screen.getByTestId('settings-git-wsl-distro')).toHaveAttribute('data-value', 'Ubuntu');
    });
    saveSettingsPanel();
    expectSettingsSaved({
        git_provider: 'wsl',
        git_wsl_distro: 'Ubuntu',
    });
    expect(trackEventMock).toHaveBeenCalledWith('git_provider_changed', { provider: 'wsl' });
});

it('tests the selected WSL Git provider without leaving settings', async () => {
    const handlers = window.__mockHandlers as Record<string, (args?: Record<string, unknown>) => unknown>;
    const originalProbe = handlers.test_git_provider;
    const probe = vi.fn(originalProbe);
    handlers.test_git_provider = probe;
    try {
        renderOpenSettings();
        fireEvent.pointerDown(screen.getByTestId('settings-git-provider'), { button: 0, pointerType: 'mouse' });
        fireEvent.click(screen.getByRole('option', { name: 'WSL2 Git' }));
        await waitFor(() => {
            expect(screen.getByTestId('settings-git-wsl-distro')).toHaveAttribute('data-value', 'Ubuntu');
        });
        fireEvent.click(screen.getByTestId('settings-git-provider-test'));
        expect(await screen.findByText('Connection works. git version 2.43.0')).toBeInTheDocument();
        expect(trackEventMock).toHaveBeenCalledWith('git_provider_tested', {
            available: 1,
            provider: 'wsl',
        });
        expect(probe).toHaveBeenCalledWith({ provider: 'wsl', distro: 'Ubuntu', documentRootPath: null });
    } finally {
        handlers.test_git_provider = originalProbe;
    }
});

it('tracks explicit WSL distribution changes without leaking distro names', async () => {
    renderOpenSettings({
        ...emptySettings,
        git_provider: 'wsl',
        git_wsl_distro: 'Ubuntu',
    });
    fireEvent.pointerDown(screen.getByTestId('settings-git-wsl-distro'), { button: 0, pointerType: 'mouse' });
    fireEvent.click(screen.getByRole('option', { name: 'Default WSL distribution' }));
    expect(trackEventMock).toHaveBeenCalledWith('git_wsl_distro_changed', {
        has_distro: 0,
    });
});

it('keeps the Git provider selector keyboard accessible', () => {
    renderOpenSettings();
    const trigger = screen.getByTestId('settings-git-provider');
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown', code: 'ArrowDown' });
    expect(screen.getByRole('option', { name: 'WSL2 Git' })).toBeInTheDocument();
});

it('saves the global Git feature preference when toggled off', () => {
    render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
    fireEvent.click(screen.getByRole('switch', { name: 'Enable Git features' }));
    fireEvent.click(screen.getByTestId('settings-save'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
        git_enabled: false,
    }));
});

it('disables AutoGit controls when Git features are disabled globally', () => {
    render(<SettingsPanel open={true} settings={{ ...emptySettings, git_enabled: false, autogit_enabled: true }} onSave={onSave} onClose={onClose}/>);
    expect(screen.getByRole('switch', { name: 'Enable Git features' })).toHaveAttribute('aria-checked', 'false');
    expectAutoGitControlsDisabled();
});

it('saves AutoGit preferences when toggled and edited', () => {
    render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
    fireEvent.click(screen.getByRole('switch', { name: 'Enable AutoGit' }));
    fireEvent.change(screen.getByTestId('settings-autogit-idle-threshold'), { target: { value: '120' } });
    fireEvent.change(screen.getByTestId('settings-autogit-inactive-threshold'), { target: { value: '45' } });
    fireEvent.click(screen.getByTestId('settings-save'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
        autogit_enabled: true,
        autogit_idle_threshold_seconds: 120,
        autogit_inactive_threshold_seconds: 45,
    }));
});

it('saves the AutoGit AI commit-message preference', () => {
    render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
    fireEvent.click(screen.getByRole('switch', { name: 'Use AI for AutoGit commit messages' }));
    fireEvent.click(screen.getByTestId('settings-save'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
        autogit_use_ai_commit_messages: true,
    }));
    expect(trackEventMock).toHaveBeenCalledWith('autogit_ai_commit_messages_changed', {
        enabled: 1,
    });
});

it('disables AutoGit controls when the current document root is not git-enabled', () => {
    render(<SettingsPanel open={true} settings={emptySettings} hasGitRepository={false} onSave={onSave} onClose={onClose}/>);
    expectAutoGitControlsDisabled();
});

it('shows the parent Git repository root', async () => {
    const handlers = window.__mockHandlers as Record<string, unknown>;
    const originalHandler = handlers.get_git_document_context;
    handlers.get_git_document_context = () => ({
        documentRootPath: '/repo/docs',
        repositoryRoot: '/repo',
        relativePathspec: 'docs',
        rootRelation: 'ancestor',
        resolutionFailure: null,
    });
    render(<SettingsPanel open={true} settings={emptySettings} hasGitRepository={true} documentRootPath="/repo/docs" onSave={onSave} onClose={onClose}/>);
    const root = await screen.findByTestId('settings-git-root');
    expect(root).toHaveTextContent('/repo');
    expect(root).toBeVisible();
    expect(screen.getByText(/Repository-wide sync actions use this parent folder/)).toBeInTheDocument();
    handlers.get_git_document_context = originalHandler;
});

it('localizes a native WSL path failure before the existing result wrapper', async () => {
    const handlers = window.__mockHandlers as Record<string, (args?: Record<string, unknown>) => unknown>;
    const originalProbe = handlers.test_git_provider;
    handlers.test_git_provider = vi.fn(() => ({ provider: 'wsl', label: 'WSL2 Git', available: false, version: null, distro: 'Ubuntu', path: null, message: 'ink:i18n-error:{"key":"git.error.wslDocumentFolderPath"}' }));
    try {
        renderOpenSettings();
        fireEvent.pointerDown(screen.getByTestId('settings-git-provider'), { button: 0, pointerType: 'mouse' });
        fireEvent.click(screen.getByRole('option', { name: 'WSL2 Git' }));
        await waitFor(() => expect(screen.getByTestId('settings-git-wsl-distro')).toHaveAttribute('data-value', 'Ubuntu'));
        fireEvent.click(screen.getByTestId('settings-git-provider-test'));
        const message = translate('en', 'git.error.wslDocumentFolderPath');
        expect(await screen.findByText(translate('en', 'settings.git.providerTestFailed', { message }))).toBeVisible();
    } finally {
        handlers.test_git_provider = originalProbe;
    }
});

})
