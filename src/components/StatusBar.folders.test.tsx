import { it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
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
describe("StatusBar folders", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        setWindowWidth(DEFAULT_WINDOW_WIDTH);
    });
    it('opens the document folder picker without a legacy mode switch', () => {
        const onSwitchFolder = vi.fn();
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={onSwitchFolder}/>);
        fireEvent.click(screen.getByRole('button', { name: 'Files' }));
        expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Work Vault' }));
        expect(onSwitchFolder).toHaveBeenCalledWith('/Users/luca/Work');
        expect(screen.queryByRole('button', { name: 'Work Vault' })).not.toBeInTheDocument();
    });
    it('displays selected folder name', () => {
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
        expect(screen.getByText('Main Vault')).toBeInTheDocument();
    });
    it('shows fallback "Document root" when document root path does not match', () => {
        render(<StatusBar documentCount={100} documentRootPath="/unknown/path" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
        expect(screen.getByText('path')).toBeInTheDocument();
    });
    it('opens folder menu on click and shows all document root options', () => {
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
        // Click the document root button to open menu
        fireEvent.click(screen.getByRole('button', { name: 'Files' }));
        expect(screen.getByText('Work Vault')).toBeInTheDocument();
    });
    it('does not show workspace management or mount controls before opt-in', () => {
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
        fireEvent.click(screen.getByRole('button', { name: 'Files' }));
        expect(screen.queryByTestId('vault-menu-manage-recentFolders')).not.toBeInTheDocument();
        expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });
    it('calls onSelectFolder when selecting a different document root', () => {
        const onSelectFolder = vi.fn();
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={onSelectFolder}/>);
        fireEvent.click(screen.getByRole('button', { name: 'Files' }));
        // Click "Work Document root"
        fireEvent.click(screen.getByText('Work Vault'));
        expect(onSelectFolder).toHaveBeenCalledWith('/Users/luca/Work');
    });
    it('closes folder menu when clicking outside', async () => {
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
        fireEvent.click(screen.getByRole('button', { name: 'Files' }));
        expect(screen.getByText('Work Vault')).toBeInTheDocument();
        // Click outside the menu
        await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
        fireEvent.pointerDown(document.body, { button: 0, pointerType: 'mouse' });
        fireEvent.pointerUp(document.body, { button: 0, pointerType: 'mouse' });
        fireEvent.click(document.body);
        await waitFor(() => expect(screen.queryByText('Work Vault')).not.toBeInTheDocument());
    });
    it('toggles folder menu open and closed', () => {
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()}/>);
        const folderButton = screen.getByRole('button', { name: 'Files' });
        fireEvent.click(folderButton);
        expect(screen.getByText('Work Vault')).toBeInTheDocument();
        // Click again to close
        fireEvent.click(folderButton);
        expect(screen.queryByText('Work Vault')).not.toBeInTheDocument();
    });
    it('shows "Open folder" option in folder menu', () => {
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onOpenFolder={vi.fn()}/>);
        fireEvent.click(screen.getByRole('button', { name: 'Files' }));
        expect(screen.getByText('Open folder')).toBeInTheDocument();
    });
    it('calls onOpenFolder when clicking "Open folder"', () => {
        const onOpenFolder = vi.fn();
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onOpenFolder={onOpenFolder}/>);
        fireEvent.click(screen.getByRole('button', { name: 'Files' }));
        fireEvent.click(screen.getByText('Open folder'));
        expect(onOpenFolder).toHaveBeenCalledOnce();
    });
    it('shows "Create folder" option in folder menu', () => {
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onCreateFolder={vi.fn()}/>);
        fireEvent.click(screen.getByRole('button', { name: 'Files' }));
        expect(screen.getByText('Create folder')).toBeInTheDocument();
    });
    it('calls onCreateFolder when clicking "Create folder"', () => {
        const onCreateFolder = vi.fn();
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onCreateFolder={onCreateFolder}/>);
        fireEvent.click(screen.getByRole('button', { name: 'Files' }));
        fireEvent.click(screen.getByText('Create folder'));
        expect(onCreateFolder).toHaveBeenCalledOnce();
    });
    it('shows add-document root options in folder menu', () => {
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onCreateFolder={vi.fn()} onOpenFolder={vi.fn()} onCloneRepository={vi.fn()}/>);
        fireEvent.click(screen.getByRole('button', { name: 'Files' }));
        expect(screen.getByText('Create folder')).toBeInTheDocument();
        expect(screen.getByText('Open folder')).toBeInTheDocument();
        expect(screen.getByText('Clone Git repo')).toBeInTheDocument();
    });
    it('closes menu after clicking "Open folder"', () => {
        render(<StatusBar documentCount={100} documentRootPath="/Users/example/Ink" recentFolders={recentFolders} onSelectFolder={vi.fn()} onOpenFolder={vi.fn()}/>);
        fireEvent.click(screen.getByRole('button', { name: 'Files' }));
        fireEvent.click(screen.getByText('Open folder'));
        // Menu should close after clicking an action
        expect(screen.queryByText('Open folder')).not.toBeInTheDocument();
    });
});
