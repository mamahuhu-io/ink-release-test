import { it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { StatusBar } from './StatusBar';
import type { RecentFolder } from '../models/documentRoots';

const recentFolders: RecentFolder[] = [
    { label: 'Main Vault', path: '/Users/example/Ink' },
    { label: 'Work Vault', path: '/Users/luca/Work' },
];

const DEFAULT_WINDOW_WIDTH = 1280;

function setWindowWidth(width: number) {
    Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: width,
    });
}

function renderDenseStatusBar() {
    return render(<StatusBar documentCount={100} modifiedCount={5} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} remoteStatus={{ branch: 'main', ahead: 0, behind: 0, hasRemote: false }} onCommitPush={vi.fn()} onClickPulse={vi.fn()} onOpenFeedback={vi.fn()} buildNumber="b281" onCheckForUpdates={vi.fn()} mcpStatus="not_installed"/>);
}

async function expectTooltip(trigger: HTMLElement, ...parts: string[]) {
    act(() => {
        fireEvent.focus(trigger);
    });
    const tooltip = await screen.findByRole('tooltip');
    for (const part of parts) {
        expect(tooltip).toHaveTextContent(part);
    }
    act(() => {
        fireEvent.blur(trigger);
    });
}

describe("StatusBar display", () => {
beforeEach(() => {
    vi.clearAllMocks();
    setWindowWidth(DEFAULT_WINDOW_WIDTH);
});

it('does not display the bottom-bar note count readout', () => {
    render(<StatusBar documentCount={9200} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
    expect(screen.queryByText('9,200 notes')).not.toBeInTheDocument();
});

it('displays build number when provided', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} buildNumber="b223"/>);
    expect(screen.getByText('b223')).toBeInTheDocument();
});

it('displays fallback build number when not provided', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
    expect(screen.getByText('b?')).toBeInTheDocument();
});

it('shows the document root reload badge while a reload is active', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} isFolderReloading/>);
    expect(screen.getByTestId('status-folder-reloading')).toHaveAccessibleName('Reloading folder from disk');
});

it('calls onCheckForUpdates when clicking build number', () => {
    const onCheckForUpdates = vi.fn();
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} buildNumber="b281" onCheckForUpdates={onCheckForUpdates}/>);
    fireEvent.click(screen.getByTestId('status-build-number'));
    expect(onCheckForUpdates).toHaveBeenCalledOnce();
});

it('build number shows the update tooltip on focus', async () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} buildNumber="b281" onCheckForUpdates={vi.fn()}/>);
    await expectTooltip(screen.getByRole('button', { name: 'Check for updates' }), 'Check for updates');
}, 10000);

it('shows Contribute button when callback is provided', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onOpenFeedback={vi.fn()}/>);
    expect(screen.getByTestId('status-feedback')).toBeInTheDocument();
    expect(screen.getByText('Contribute')).toBeInTheDocument();
});

it('calls onOpenFeedback when Contribute is clicked', () => {
    const onOpenFeedback = vi.fn();
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onOpenFeedback={onOpenFeedback}/>);
    fireEvent.click(screen.getByTestId('status-feedback'));
    expect(onOpenFeedback).toHaveBeenCalledOnce();
});

it('shows and opens Docs from the bottom bar', () => {
    const onOpenDocs = vi.fn();
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onOpenDocs={onOpenDocs}/>);
    expect(screen.getByTestId('status-docs')).toHaveTextContent('Docs');
    fireEvent.click(screen.getByTestId('status-docs'));
    expect(onOpenDocs).toHaveBeenCalledOnce();
});

it('shows a theme toggle instead of the notifications placeholder', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} themeMode="light" onToggleThemeMode={vi.fn()}/>);
    expect(screen.getByTestId('status-theme-mode')).toHaveAccessibleName('Switch to dark mode');
    expect(screen.queryByLabelText('Notifications are coming soon')).not.toBeInTheDocument();
});

it('end-aligns the theme tooltip to keep it inside the right window edge', async () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} themeMode="light" onToggleThemeMode={vi.fn()} onOpenSettings={vi.fn()}/>);
    act(() => {
        fireEvent.focus(screen.getByTestId('status-theme-mode'));
    });
    const tooltip = await screen.findByTestId('status-theme-mode-tooltip');
    expect(tooltip).toHaveAttribute('data-align', 'end');
    expect(tooltip).toHaveTextContent('Switch to dark mode');
});

it('calls onToggleThemeMode from the bottom bar', () => {
    const onToggleThemeMode = vi.fn();
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} themeMode="dark" onToggleThemeMode={onToggleThemeMode}/>);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    expect(onToggleThemeMode).toHaveBeenCalledOnce();
});

it('keeps the bottom bar compact and unwrapped at medium widths', () => {
    setWindowWidth(980);
    renderDenseStatusBar();
    expect(screen.getByTestId('status-bar')).toHaveStyle({
        flexWrap: 'nowrap',
        height: '30px',
    });
    expect(screen.getByTestId('status-commit-push')).toBeInTheDocument();
    expect(screen.getByTestId('status-pulse')).toBeInTheDocument();
    expect(screen.getByTestId('status-feedback')).toBeInTheDocument();
    expect(screen.queryByText('Commit')).not.toBeInTheDocument();
    expect(screen.queryByText('History')).not.toBeInTheDocument();
    expect(screen.queryByText('Contribute')).not.toBeInTheDocument();
});

it('collapses status labels to icon-first controls at very narrow widths', () => {
    setWindowWidth(920);
    renderDenseStatusBar();
    expect(screen.getByTestId('status-bar')).toHaveStyle({
        flexWrap: 'nowrap',
        height: '30px',
    });
    expect(screen.getByTestId('status-commit-push')).toBeInTheDocument();
    expect(screen.getByTestId('status-pulse')).toBeInTheDocument();
    expect(screen.getByTestId('status-feedback')).toBeInTheDocument();
    expect(screen.getByTestId('status-build-number')).toBeInTheDocument();
    expect(screen.queryByTestId('status-claude-code')).not.toBeInTheDocument();
    expect(screen.queryByText('Commit')).not.toBeInTheDocument();
    expect(screen.queryByText('History')).not.toBeInTheDocument();
    expect(screen.queryByText('Contribute')).not.toBeInTheDocument();
    expect(screen.queryByText('No remote')).not.toBeInTheDocument();
    expect(screen.queryByText('MCP')).not.toBeInTheDocument();
    expect(screen.queryByText('b281')).not.toBeInTheDocument();
    expect(screen.queryByText('Claude Code missing')).not.toBeInTheDocument();
});

it('keeps both icon groups on one compact row at narrow widths', () => {
    setWindowWidth(900);
    renderDenseStatusBar();
    expect(screen.getByTestId('status-bar')).toHaveStyle({
        flexWrap: 'nowrap',
        height: '30px',
    });
    expect(screen.getByTestId('status-commit-push')).toBeInTheDocument();
    expect(screen.getByTestId('status-pulse')).toBeInTheDocument();
    expect(screen.getByTestId('status-feedback')).toBeInTheDocument();
});

it('does not render the legacy AI agent control in the status bar', () => {
    setWindowWidth(920);
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
    expect(screen.queryByTestId('status-ai-agents')).not.toBeInTheDocument();
    expect(screen.queryByText('Claude')).not.toBeInTheDocument();
});

it('shows MCP warning badge when status is not_installed', async () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} mcpStatus="not_installed"/>);
    expect(screen.getByTestId('status-mcp')).toBeInTheDocument();
    await expectTooltip(screen.getByRole('button', { name: 'External AI tools not connected — click to set up' }), 'External AI tools not connected — click to set up');
});

it('hides MCP badge when status is installed', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} mcpStatus="installed"/>);
    expect(screen.queryByTestId('status-mcp')).not.toBeInTheDocument();
});

it('hides MCP badge when status is checking', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} mcpStatus="checking"/>);
    expect(screen.queryByTestId('status-mcp')).not.toBeInTheDocument();
});

it('hides MCP badge when no mcpStatus prop provided', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
    expect(screen.queryByTestId('status-mcp')).not.toBeInTheDocument();
});

it('hides MCP badge when AI features are disabled', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} aiFeaturesEnabled={false} mcpStatus="not_installed"/>);
    expect(screen.queryByTestId('status-mcp')).not.toBeInTheDocument();
});

it('calls onInstallMcp when clicking MCP badge with not_installed status', () => {
    const onInstallMcp = vi.fn();
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} mcpStatus="not_installed" onInstallMcp={onInstallMcp}/>);
    fireEvent.click(screen.getByTestId('status-mcp'));
    expect(onInstallMcp).toHaveBeenCalledOnce();
});

it('does not render the legacy Claude Code badge in the status bar', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
    expect(screen.queryByTestId('status-claude-code')).not.toBeInTheDocument();
});
})
