import { vi } from "vitest";
import type { CommandAction } from "./useCommandRegistry";

export function makeConfig(overrides: Record<string, unknown> = {}) {
	return {
		activeTabPath: "/vault/test.md",
		entries: [],
		modifiedCount: 0,
		onQuickOpen: vi.fn(),
		onCreateDocument: vi.fn(),
		onSave: vi.fn(),
		onPastePlainText: vi.fn(),
		onOpenSettings: vi.fn(),
		onDeleteDocument: vi.fn(),
		onArchiveDocument: vi.fn(),
		onUnarchiveDocument: vi.fn(),
		onCommitPush: vi.fn(),
		onResolveConflicts: vi.fn(),
		onSetViewMode: vi.fn(),
		onToggleInspector: vi.fn(),
		onToggleDiff: vi.fn(),
		onToggleRawEditor: vi.fn(),
		documentWidth: "normal",
		defaultDocumentWidth: "normal",
		onSetDocumentWidth: vi.fn(),
		onSetDefaultDocumentWidth: vi.fn(),
		onToggleAIChat: vi.fn(),
		onOpenFolder: vi.fn(),
		activeDocumentModified: false,
		onZoomIn: vi.fn(),
		onZoomOut: vi.fn(),
		onZoomReset: vi.fn(),
		zoomLevel: 100,
		onSelect: vi.fn(),
		onCloseTab: vi.fn(),
		onGoBack: vi.fn(),
		onGoForward: vi.fn(),
		canGoBack: false,
		canGoForward: false,
		onCheckForUpdates: vi.fn(),
		onCreateType: vi.fn(),
		...overrides,
	};
}

export function findCommand(
	commands: CommandAction[],
	id: string,
): CommandAction | undefined {
	return commands.find((c) => c.id === id);
}

export function requireCommand(
	command: CommandAction | undefined,
): CommandAction {
	if (!command) throw new Error("Expected command to exist");
	return command;
}
