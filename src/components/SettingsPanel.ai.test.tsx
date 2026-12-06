import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SettingsPanel } from './SettingsPanel';
import type { Settings } from '../types';
import type { AiAgentsStatus } from '../lib/aiAgents';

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

describe("SettingsPanel ai", () => {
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

it('separates local agents, local models, and API models in AI settings', async () => {
    const aiAgentsStatus: AiAgentsStatus = {
        claude_code: { status: 'installed', version: '2.1.18' },
        codex: { status: 'missing', version: null },
        copilot: { status: 'missing', version: null },
        opencode: { status: 'missing', version: null },
        pi: { status: 'missing', version: null },
        antigravity: { status: 'missing', version: null },
        kiro: { status: 'missing', version: null },
        hermes: { status: 'missing', version: null },
    };
    render(<SettingsPanel open={true} settings={emptySettings} aiAgentsStatus={aiAgentsStatus} onSave={onSave} onClose={onClose}/>);
    expect(screen.getByText('Recognized local agents')).toBeInTheDocument();
    expect(screen.getByText('Claude Code')).toBeInTheDocument();
    expect(screen.getByText('2.1.18')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Local model' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'API model' })).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Local model' }), { button: 0, ctrlKey: false });
    fireEvent.change(screen.getByLabelText('Model ID'), { target: { value: 'llama3.2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Test model' }));
    expect(await screen.findByText('Connection works. The model replied successfully.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add local model' })).toBeInTheDocument();
    expect(screen.queryByText('Recognized local agents')).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'API model' }), { button: 0, ctrlKey: false });
    expect(screen.getByRole('button', { name: 'Add API model' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add local model' })).not.toBeInTheDocument();
    const providerButton = screen.getByText('OpenAI').closest('button');
    expect(providerButton).not.toBeNull();
    if (!providerButton) throw new Error('Missing model configuration button');
    fireEvent.pointerDown(providerButton, { button: 0, pointerType: 'mouse' });
    fireEvent.click(screen.getByRole('option', { name: 'Gemini' }));
    expect(screen.getByDisplayValue('Gemini')).toBeInTheDocument();
    expect(screen.getByDisplayValue('https://generativelanguage.googleapis.com/v1beta/openai')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('gemini-2.5-flash')).toBeInTheDocument();
});

it('supports API key storage for local model providers', async () => {
    renderOpenSettings();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Local model' }), { button: 0, ctrlKey: false });
    expect(screen.getByText('Local providers are called from this device. If your local server requires a key, save it locally or read it from an environment variable.')).toBeInTheDocument();
    expect(screen.getByText('API key storage')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Model ID'), { target: { value: 'local-llama' } });
    const keyStorageButton = screen.getByText('No key').closest('button');
    expect(keyStorageButton).not.toBeNull();
    if (!keyStorageButton) throw new Error('Missing model configuration button');
    fireEvent.pointerDown(keyStorageButton, { button: 0, pointerType: 'mouse' });
    fireEvent.click(screen.getByRole('option', { name: 'Save locally in Ink' }));
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'lm-secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add local model' }));
    await waitFor(() => expect(screen.getByText('Ollama · local-llama')).toBeInTheDocument());
    saveSettingsPanel();
    expectSettingsSaved({
        ai_model_providers: [
            expect.objectContaining({
                kind: 'ollama',
                api_key_storage: 'local_file',
                api_key_env_var: null,
                models: [expect.objectContaining({ id: 'local-llama' })],
            }),
        ],
    });
});

it('lets users disable AI surfaces without showing missing-agent setup', () => {
    render(<SettingsPanel open={true} settings={{ ...emptySettings, ai_features_enabled: false }} onSave={onSave} onClose={onClose}/>);
    expect(within(screen.getByTestId('settings-ai-features-enabled')).getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByText('Recognized local agents')).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId('settings-ai-features-enabled')).getByRole('switch'));
    saveSettingsPanel();
    expectSettingsSaved({ ai_features_enabled: true });
});

it('anchors the default agent dropdown with the popper strategy', () => {
    render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
    fireEvent.pointerDown(screen.getByTestId('settings-default-ai-agent'), { button: 0, pointerType: 'mouse' });
    expect(document.querySelector('[data-anchor-strategy="popper"]')).toBeInTheDocument();
});

it('keeps keyboard opening enabled for the default agent dropdown', () => {
    render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={onClose}/>);
    const trigger = screen.getByTestId('settings-default-ai-agent');
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown', code: 'ArrowDown' });
    expect(document.querySelector('[data-anchor-strategy="popper"]')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Codex/i })).toBeInTheDocument();
});

it('copies the MCP config from the AI Agents section', () => {
    const onCopyMcpConfig = vi.fn();
    render(<SettingsPanel open={true} settings={emptySettings} onSave={onSave} onCopyMcpConfig={onCopyMcpConfig} onClose={onClose}/>);
    fireEvent.click(screen.getByRole('button', { name: 'Copy MCP config' }));
    expect(onCopyMcpConfig).toHaveBeenCalledOnce();
});
})
