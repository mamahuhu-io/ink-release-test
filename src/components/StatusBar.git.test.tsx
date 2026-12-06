import { it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, within } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { StatusBar } from './StatusBar';
import * as mockTauri from '../mock-tauri/index';
import { StatusBarPrimarySection } from './status-bar/StatusBarSections';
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

describe("StatusBar git", () => {
beforeEach(() => {
    vi.clearAllMocks();
    setWindowWidth(DEFAULT_WINDOW_WIDTH);
});

it('displays the active git branch in the status bar', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} remoteStatus={{ branch: 'feature/drafts', ahead: 0, behind: 0, hasRemote: true }}/>);
    expect(screen.getByTestId('status-git-branch')).toHaveTextContent('feature/drafts');
    expect(screen.getByTestId('status-git-branch')).toHaveAccessibleName('Current branch: feature/drafts');
});

it('shows Changes badge with count when modifiedCount is > 0', () => {
    render(<StatusBar documentCount={100} modifiedCount={3} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
    expect(screen.getByTestId('status-modified-count')).toBeInTheDocument();
    expect(screen.getByText('Changes')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
});

it('does not show Changes badge when modifiedCount is 0', () => {
    render(<StatusBar documentCount={100} modifiedCount={0} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
    expect(screen.queryByTestId('status-modified-count')).not.toBeInTheDocument();
});

it('does not show Changes badge when modifiedCount is not provided', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
    expect(screen.queryByTestId('status-modified-count')).not.toBeInTheDocument();
});

it('calls onClickPending when clicking the pending count', () => {
    const onClickPending = vi.fn();
    render(<StatusBar documentCount={100} modifiedCount={5} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onClickPending={onClickPending}/>);
    fireEvent.click(screen.getByTestId('status-modified-count'));
    expect(onClickPending).toHaveBeenCalledOnce();
});

it('pending changes tooltip is available on keyboard focus', async () => {
    render(<StatusBar documentCount={100} modifiedCount={3} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onClickPending={vi.fn()}/>);
    await expectTooltip(screen.getByRole('button', { name: 'View pending changes' }), 'View pending changes');
});

it('shows Pull required label when syncStatus is pull_required', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} syncStatus="pull_required"/>);
    expect(screen.getByText('Pull required')).toBeInTheDocument();
});

it('shows an offline chip when offline', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} isOffline={true}/>);
    expect(screen.getByTestId('status-offline')).toHaveTextContent('Offline');
});

it('shows a no-remote chip when the active Git repository has no remote', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} remoteStatus={{ branch: 'main', ahead: 0, behind: 0, hasRemote: false }}/>);
    expect(screen.getByTestId('status-no-remote')).toHaveTextContent('No remote');
});

it('opens the add-remote flow when clicking the no-remote chip', () => {
    const onAddRemote = vi.fn();
    render(<TooltipProvider>
        <StatusBarPrimarySection modifiedCount={0} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onAddRemote={onAddRemote} syncStatus="idle" lastSyncTime={null} conflictCount={0} remoteStatus={{ branch: 'main', ahead: 0, behind: 0, hasRemote: false }}/>
      </TooltipProvider>);
    fireEvent.click(screen.getByTestId('status-no-remote'));
    expect(onAddRemote).toHaveBeenCalledOnce();
});

it('calls onPullAndPush when clicking Pull required badge', () => {
    const onPullAndPush = vi.fn();
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} syncStatus="pull_required" onPullAndPush={onPullAndPush}/>);
    fireEvent.click(screen.getByTestId('status-sync'));
    expect(onPullAndPush).toHaveBeenCalledOnce();
});

it('shows git status popup when clicking idle sync badge', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} syncStatus="idle" remoteStatus={{ branch: 'main', ahead: 2, behind: 1, hasRemote: true }}/>);
    fireEvent.click(screen.getByTestId('status-sync'));
    expect(screen.getByTestId('status-bar')).toHaveStyle({ zIndex: '30' });
    const popup = screen.getByTestId('git-status-popup');
    expect(popup).toBeInTheDocument();
    expect(within(popup).getByText('Branch: main')).toBeInTheDocument();
    expect(screen.getByText(/2 ahead/)).toBeInTheDocument();
    expect(screen.getByText(/1 behind/)).toBeInTheDocument();
});

it('keeps sync controls repository-independent when multiple recentFolders are active', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} repositories={[
            { path: '/Users/example/Ink', label: 'Main Vault', defaultForNewNotes: true },
            { path: '/Users/luca/Work', label: 'Work Vault', defaultForNewNotes: false },
        ]} selectedRepositoryPath="/Users/luca/Work" onRepositoryChange={vi.fn()} syncStatus="idle" remoteStatus={{ branch: 'main', ahead: 0, behind: 0, hasRemote: true }}/>);
    expect(screen.getByTestId('status-sync')).not.toHaveTextContent('Work Vault');
    expect(screen.getByTestId('status-sync')).toHaveTextContent('Not synced');
    fireEvent.click(screen.getByTestId('status-sync'));
    expect(screen.queryByTestId('git-status-repository-select')).not.toBeInTheDocument();
});

it('shows History badge in status bar', () => {
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} hasGitRepository/>);
    expect(screen.getByTestId('status-pulse')).toBeInTheDocument();
    expect(screen.getByText('History')).toBeInTheDocument();
});

it('calls onClickPulse when clicking History badge', () => {
    const onClickPulse = vi.fn();
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} hasGitRepository onClickPulse={onClickPulse}/>);
    fireEvent.click(screen.getByTestId('status-pulse'));
    expect(onClickPulse).toHaveBeenCalledOnce();
});

it('replaces git controls with a missing-Git warning when hasGitRepository is false', () => {
    render(<StatusBar documentCount={100} modifiedCount={5} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} hasGitRepository={false} onClickPulse={vi.fn()} onCommitPush={vi.fn()}/>);
    expect(screen.getByTestId('status-missing-git')).toBeInTheDocument();
    expect(screen.getByText('Git disabled')).toBeInTheDocument();
    expect(screen.queryByTestId('status-pulse')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-commit-push')).not.toBeInTheDocument();
});

it('hides all git controls when Git features are disabled globally', () => {
    render(<StatusBar documentCount={100} modifiedCount={5} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} gitFeaturesEnabled={false} hasGitRepository={false} onInitializeGit={vi.fn()} onClickPulse={vi.fn()} onCommitPush={vi.fn()}/>);
    expect(screen.queryByTestId('status-missing-git')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-pulse')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-commit-push')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-changes')).not.toBeInTheDocument();
});

it('opens Git setup from the missing-Git warning with mouse and keyboard', () => {
    const onInitializeGit = vi.fn();
    render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} hasGitRepository={false} onInitializeGit={onInitializeGit}/>);
    const warning = screen.getByTestId('status-missing-git');
    fireEvent.click(warning);
    expect(onInitializeGit).toHaveBeenCalledOnce();
    warning.focus();
    fireEvent.keyDown(warning, { key: 'Enter' });
    expect(onInitializeGit).toHaveBeenCalledTimes(2);
});

it('shows Commit button in status bar', () => {
    const onCommitPush = vi.fn();
    render(<StatusBar documentCount={100} modifiedCount={5} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onCommitPush={onCommitPush}/>);
    expect(screen.getByTestId('status-commit-push')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('status-commit-push'));
    expect(onCommitPush).toHaveBeenCalledOnce();
});

it('activates the Commit button with the keyboard', () => {
    const onCommitPush = vi.fn();
    render(<StatusBar documentCount={100} modifiedCount={5} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onCommitPush={onCommitPush}/>);
    const commitButton = screen.getByTestId('status-commit-push');
    commitButton.focus();
    fireEvent.keyDown(commitButton, { key: 'Enter' });
    expect(onCommitPush).toHaveBeenCalledOnce();
});

it('shows Commit progress feedback and blocks duplicate activation while pending', () => {
    const onCommitPush = vi.fn();
    render(<StatusBar documentCount={100} modifiedCount={5} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onCommitPush={onCommitPush} commitActionPending/>);
    const commitButton = screen.getByTestId('status-commit-push');
    expect(commitButton).toHaveAttribute('aria-busy', 'true');
    expect(commitButton).toHaveAttribute('aria-disabled', 'true');
    expect(commitButton.querySelector('.animate-spin')).not.toBeNull();
    fireEvent.click(commitButton);
    fireEvent.keyDown(commitButton, { key: 'Enter' });
    fireEvent.keyDown(commitButton, { key: ' ' });
    expect(onCommitPush).not.toHaveBeenCalled();
});

it('uses a local-only tooltip for the commit button when no remote is configured', async () => {
    render(<StatusBar documentCount={100} modifiedCount={5} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onCommitPush={vi.fn()} remoteStatus={{ branch: 'main', ahead: 0, behind: 0, hasRemote: false }}/>);
    await expectTooltip(screen.getByRole('button', { name: 'Commit changes locally' }), 'Commit changes locally');
});

it('shows Commit button even when no modified files', () => {
    render(<StatusBar documentCount={100} modifiedCount={0} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onCommitPush={vi.fn()}/>);
    expect(screen.getByTestId('status-commit-push')).toBeInTheDocument();
});

it('hides Commit button when no onCommitPush callback', () => {
    render(<StatusBar documentCount={100} modifiedCount={5} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
    expect(screen.queryByTestId('status-commit-push')).not.toBeInTheDocument();
});
it('passes the status-bar language into its mouse-opened remote dialog', async () => {
    vi.spyOn(mockTauri, 'mockInvoke').mockResolvedValueOnce({ branch: 'main', ahead: 0, behind: 0, hasRemote: false });
    render(<TooltipProvider><StatusBarPrimarySection modifiedCount={0} documentRootPath="/repository" recentFolders={recentFolders} onSelectFolder={vi.fn()} syncStatus="idle" lastSyncTime={null} conflictCount={0} locale="zh-CN" remoteStatus={{ branch: 'main', ahead: 0, behind: 0, hasRemote: false }} /></TooltipProvider>);
    fireEvent.click(screen.getByTestId('status-no-remote'));
    expect(await screen.findByText(/将此本地仓库连接到 Git 远程仓库/)).toBeInTheDocument();
});

})
