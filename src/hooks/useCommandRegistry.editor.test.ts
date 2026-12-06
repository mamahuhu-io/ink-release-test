import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NEW_AI_CHAT_EVENT, OPEN_AI_CHAT_EVENT } from "../utils/aiPromptBridge";
import { formatShortcutDisplay } from "./appCommandCatalog";
import { useCommandRegistry } from "./useCommandRegistry";
import {
	findCommand,
	makeConfig,
	requireCommand,
} from "./useCommandRegistry.testUtils";

function expectFolderCommandStates(
	overrides: Record<string, unknown>,
	expected: {
		copy: boolean;
		delete: boolean;
		rename: boolean;
		reveal: boolean;
	},
) {
	const { result } = renderHook(() =>
		useCommandRegistry(makeConfig(overrides)),
	);

	expect(findCommand(result.current, "reveal-selected-folder")?.enabled).toBe(
		expected.reveal,
	);
	expect(
		findCommand(result.current, "copy-selected-folder-path")?.enabled,
	).toBe(expected.copy);
	expect(findCommand(result.current, "rename-folder")?.enabled).toBe(
		expected.rename,
	);
	expect(findCommand(result.current, "delete-folder")?.enabled).toBe(
		expected.delete,
	);
}

describe("useCommandRegistry", () => {
	it("disables Toggle Raw Editor when the active file cannot switch to rich mode", () => {
		const config = makeConfig({ onToggleRawEditor: undefined });
		const { result } = renderHook(() => useCommandRegistry(config));
		expect(findCommand(result.current, "toggle-raw-editor")?.enabled).toBe(
			false,
		);
	});

	it("exposes command palette actions for note width modes", () => {
		const onSetDocumentWidth = vi.fn();
		const config = makeConfig({ documentWidth: "normal", onSetDocumentWidth });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "set-document-width-wide");

		expect(cmd).toBeDefined();
		expect(requireCommand(cmd).group).toBe("View");
		expect(requireCommand(cmd).label).toBe("Use wide document width");
		expect(requireCommand(cmd).keywords).toContain("wide");

		requireCommand(cmd).execute();

		expect(onSetDocumentWidth).toHaveBeenCalledWith("wide");
	});

	it("omits saved-view ordering even when move callbacks are available", () => {
		const onMoveSelectedViewUp = vi.fn();
		const onMoveSelectedViewDown = vi.fn();
		const config = makeConfig({
			selectedViewName: "Active Projects",
			onMoveSelectedViewUp,
			onMoveSelectedViewDown,
			canMoveSelectedViewUp: true,
			canMoveSelectedViewDown: true,
		});
		const { result } = renderHook(() => useCommandRegistry(config));

		const moveUp = findCommand(result.current, "move-view-up");
		const moveDown = findCommand(result.current, "move-view-down");

		expect(moveUp).toBeUndefined();
		expect(moveDown).toBeUndefined();
		expect(onMoveSelectedViewUp).not.toHaveBeenCalled();
		expect(onMoveSelectedViewDown).not.toHaveBeenCalled();
	});

	it("omits saved-view ordering at either boundary", () => {
		const config = makeConfig({
			selectedViewName: "Top View",
			onMoveSelectedViewUp: vi.fn(),
			onMoveSelectedViewDown: vi.fn(),
			canMoveSelectedViewUp: false,
			canMoveSelectedViewDown: true,
		});
		const { result } = renderHook(() => useCommandRegistry(config));

		expect(findCommand(result.current, "move-view-up")).toBeUndefined();
		expect(findCommand(result.current, "move-view-down")).toBeUndefined();
	});

	it("disables the command for the active note width mode", () => {
		const config = makeConfig({ documentWidth: "wide" });
		const { result } = renderHook(() => useCommandRegistry(config));

		expect(findCommand(result.current, "set-document-width-wide")?.enabled).toBe(
			false,
		);
		expect(findCommand(result.current, "set-document-width-normal")?.enabled).toBe(
			true,
		);
	});

	it("exposes command palette actions for the default note width", () => {
		const onSetDefaultDocumentWidth = vi.fn();
		const config = makeConfig({
			defaultDocumentWidth: "normal",
			onSetDefaultDocumentWidth,
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "set-default-document-width-wide");

		expect(cmd).toMatchObject({
			label: "Use wide document width by default",
			group: "View",
			enabled: true,
		});

		requireCommand(cmd).execute();
		expect(onSetDefaultDocumentWidth).toHaveBeenCalledWith("wide");
	});

	it("exposes command palette actions for light and dark mode", () => {
		const onSetThemeMode = vi.fn();
		const config = makeConfig({ onSetThemeMode });
		const { result } = renderHook(() => useCommandRegistry(config));
		const lightMode = findCommand(result.current, "use-light-mode");
		const darkMode = findCommand(result.current, "use-dark-mode");
		const systemMode = findCommand(result.current, "use-system-theme-mode");

		expect(lightMode).toMatchObject({
			label: "Use Light Mode",
			enabled: true,
			group: "Settings",
		});
		expect(darkMode).toMatchObject({
			label: "Use Dark Mode",
			enabled: true,
			group: "Settings",
		});
		expect(systemMode).toMatchObject({
			label: "Use System Theme",
			enabled: true,
			group: "Settings",
		});

		lightMode?.execute();
		darkMode?.execute();
		systemMode?.execute();

		expect(onSetThemeMode).toHaveBeenNthCalledWith(1, "light");
		expect(onSetThemeMode).toHaveBeenNthCalledWith(2, "dark");
		expect(onSetThemeMode).toHaveBeenNthCalledWith(3, "system");
	});

	it("includes a New AI chat command that opens and resets the panel session", () => {
		vi.useFakeTimers();
		const config = makeConfig();
		const dispatchSpy = vi.spyOn(window, "dispatchEvent");
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "new-ai-chat");

		expect(cmd).toBeDefined();
		expect(requireCommand(cmd).group).toBe("View");
		expect(requireCommand(cmd).label).toBe("New AI chat");
		expect(requireCommand(cmd).enabled).toBe(true);

		requireCommand(cmd).execute();

		expect(dispatchSpy).toHaveBeenCalledWith(
			expect.objectContaining({ type: OPEN_AI_CHAT_EVENT }),
		);
		vi.runOnlyPendingTimers();
		expect(dispatchSpy).toHaveBeenCalledWith(
			expect.objectContaining({ type: NEW_AI_CHAT_EVENT }),
		);
		dispatchSpy.mockRestore();
		vi.useRealTimers();
	});

	it("omits Inbox navigation when the explicit workflow is disabled", () => {
		const config = makeConfig({ showInbox: false });
		const { result } = renderHook(() => useCommandRegistry(config));
		expect(findCommand(result.current, "go-inbox")).toBeUndefined();
	});

	it("enables folder commands when a folder is selected", () => {
		expectFolderCommandStates(
			{
				selection: { kind: "folder", path: "projects" },
				onRenameFolder: vi.fn(),
				onDeleteFolder: vi.fn(),
				onRevealSelectedFolder: vi.fn(),
				onCopySelectedFolderPath: vi.fn(),
			},
			{ copy: true, delete: true, rename: true, reveal: true },
		);
	});

	it("disables folder commands outside folder selection", () => {
		expectFolderCommandStates(
			{
				selection: { kind: "filter", filter: "all" },
				onRenameFolder: vi.fn(),
				onDeleteFolder: vi.fn(),
				onRevealSelectedFolder: vi.fn(),
				onCopySelectedFolderPath: vi.fn(),
			},
			{ copy: false, delete: false, rename: false, reveal: false },
		);
	});

	it("keeps root folder reveal and copy commands enabled without destructive actions", () => {
		expectFolderCommandStates(
			{
				selection: { kind: "folder", path: "", rootPath: "/Users/example/Ink" },
				onRenameFolder: vi.fn(),
				onDeleteFolder: vi.fn(),
				onRevealSelectedFolder: vi.fn(),
				onCopySelectedFolderPath: vi.fn(),
			},
			{ copy: true, delete: false, rename: false, reveal: true },
		);
	});

	it("executes folder command callbacks", () => {
		const onRenameFolder = vi.fn();
		const onDeleteFolder = vi.fn();
		const onRevealSelectedFolder = vi.fn();
		const onCopySelectedFolderPath = vi.fn();
		const config = makeConfig({
			selection: { kind: "folder", path: "projects" },
			onRenameFolder,
			onDeleteFolder,
			onRevealSelectedFolder,
			onCopySelectedFolderPath,
		});
		const { result } = renderHook(() => useCommandRegistry(config));

		requireCommand(
			findCommand(result.current, "reveal-selected-folder"),
		).execute();
		requireCommand(
			findCommand(result.current, "copy-selected-folder-path"),
		).execute();
		requireCommand(findCommand(result.current, "rename-folder")).execute();
		requireCommand(findCommand(result.current, "delete-folder")).execute();

		expect(onRevealSelectedFolder).toHaveBeenCalledTimes(1);
		expect(onCopySelectedFolderPath).toHaveBeenCalledTimes(1);
		expect(onRenameFolder).toHaveBeenCalledTimes(1);
		expect(onDeleteFolder).toHaveBeenCalledTimes(1);
	});

	it("omits the removed daily-note command", () => {
		const config = makeConfig();
		const { result } = renderHook(() => useCommandRegistry(config));
		expect(findCommand(result.current, "open-daily-note")).toBeUndefined();
	});

	it("includes Contribute in the Settings group when available", () => {
		const onOpenFeedback = vi.fn();
		const config = makeConfig({ onOpenFeedback });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "open-contribute");
		expect(cmd).toBeDefined();
		expect(requireCommand(cmd).label).toBe("Contribute");
		expect(requireCommand(cmd).group).toBe("Settings");
		expect(requireCommand(cmd).enabled).toBe(true);

		requireCommand(cmd).execute();
		expect(onOpenFeedback).toHaveBeenCalledOnce();
	});

	it("keeps a single canonical New document command when generic note types are present", () => {
		const config = makeConfig({
			entries: [
				{ path: "/type-note.md", title: "Note", isA: "Type" },
				{ path: "/lowercase-note.md", title: "lowercase-note", isA: "note" },
			],
		});
		const { result } = renderHook(() => useCommandRegistry(config));

		const newDocumentCommands = result.current.filter(
			(command) => command.label.toLowerCase() === "new document",
		);

		expect(newDocumentCommands).toHaveLength(1);
		expect(newDocumentCommands[0]).toMatchObject({
			id: "create-document",
			shortcut: formatShortcutDisplay({ display: "⌘N" }),
		});
	});

	it("exposes a current-folder create command only when a folder is selected", () => {
		const onCreateDocument = vi.fn();
		const { result } = renderHook(() =>
			useCommandRegistry(
				makeConfig({
					onCreateDocument,
					selection: {
						kind: "folder",
						path: "Projects/2026 Planning",
						rootPath: "/vault",
					},
				}),
			),
		);

		const command = findCommand(result.current, "create-document-current-folder");
		expect(command).toMatchObject({
			label: "Create new document in current folder",
			group: "Document",
			enabled: true,
		});

		requireCommand(command).execute();
		expect(onCreateDocument).toHaveBeenCalledWith({
			creationPath: "folder_command_palette",
			folderPath: "Projects/2026 Planning",
			documentRootPath: "/vault",
		});
	});

	it("does not expose the retired sheet creation command", () => {
		const onCreateDocument = vi.fn();
		const { result } = renderHook(() =>
			useCommandRegistry(makeConfig({ onCreateDocument })),
		);

		const command = findCommand(result.current, "create-sheet");
		expect(command).toBeUndefined();
		expect(onCreateDocument).not.toHaveBeenCalled();
	});

	it("disables the current-folder create command outside folder selections", () => {
		const { result } = renderHook(() =>
			useCommandRegistry(
				makeConfig({
					selection: { kind: "filter", filter: "all" },
				}),
			),
		);

		expect(
			findCommand(result.current, "create-document-current-folder")?.enabled,
		).toBe(false);
	});

	it("exposes paste without formatting in the command palette", () => {
		const onPastePlainText = vi.fn();
		const { result } = renderHook(() =>
			useCommandRegistry(makeConfig({ onPastePlainText })),
		);
		const command = findCommand(result.current, "paste-plain-text");

		expect(command).toMatchObject({
			label: "Paste without formatting",
			group: "Document",
			shortcut: formatShortcutDisplay({ display: "⌘⇧V" }),
			enabled: true,
		});

		requireCommand(command).execute();
		expect(onPastePlainText).toHaveBeenCalledOnce();
	});

	it("omits knowledge creation and navigation even with type definitions", () => {
		const onCreateType = vi.fn();
		const onCreateDocumentOfType = vi.fn();
		const config = makeConfig({
			onCreateType,
			onCreateDocumentOfType,
			entries: [
				{ path: "/type-definition.md", title: "Type", isA: "Type" },
				{ path: "/recipe-definition.md", title: "Recipe", isA: "Type" },
			],
		});
		const { result } = renderHook(() => useCommandRegistry(config));

		const newTypeCommands = result.current.filter(
			(command) => command.label === "New Type",
		);

		expect(newTypeCommands).toHaveLength(0);
		expect(findCommand(result.current, "list-type")).toBeUndefined();
		expect(onCreateType).not.toHaveBeenCalled();
		expect(onCreateDocumentOfType).not.toHaveBeenCalled();
	});
});
