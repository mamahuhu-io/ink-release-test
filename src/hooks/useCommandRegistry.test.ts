import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { formatShortcutDisplay } from "./appCommandCatalog";
import { buildViewCommands, useCommandRegistry } from "./useCommandRegistry";
import {
	findCommand,
	makeConfig,
	requireCommand,
} from "./useCommandRegistry.testUtils";

describe("useCommandRegistry", () => {
	it("omits the retired Backlinks action at its producer while keeping History executable", () => {
		const config = makeConfig();
		const commands = buildViewCommands({
			...config,
			documentWidth: "normal",
			defaultDocumentWidth: "normal",
		});

		expect(findCommand(commands, "toggle-backlinks")).toBeUndefined();
		const history = requireCommand(findCommand(commands, "toggle-inspector"));
		expect(history).toMatchObject({ label: "Toggle Document History", enabled: true });
		history.execute();
		expect(config.onToggleInspector).toHaveBeenCalledExactlyOnceWith();
	});

	it("omits metadata icon commands from the document command group", () => {
		const config = makeConfig({ onSetDocumentIcon: vi.fn() });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "set-document-icon");
		expect(cmd).toBeUndefined();
		expect(config.onSetDocumentIcon).not.toHaveBeenCalled();
	});

	it("omits metadata icon commands even with an active file and callback", () => {
		const config = makeConfig({ onSetDocumentIcon: vi.fn() });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "set-document-icon");
		expect(cmd).toBeUndefined();
		expect(config.onSetDocumentIcon).not.toHaveBeenCalled();
	});

	it("omits metadata icon commands without an active file", () => {
		const config = makeConfig({ activeTabPath: null, onSetDocumentIcon: vi.fn() });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "set-document-icon");
		expect(cmd).toBeUndefined();
		expect(config.onSetDocumentIcon).not.toHaveBeenCalled();
	});

	it("omits metadata icon removal even when the file has an icon", () => {
		const config = makeConfig({
			onRemoveDocumentIcon: vi.fn(),
			activeDocumentHasIcon: true,
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "remove-document-icon");
		expect(cmd).toBeUndefined();
		expect(config.onRemoveDocumentIcon).not.toHaveBeenCalled();
	});

	it("omits metadata icon removal when no icon is present", () => {
		const config = makeConfig({
			onRemoveDocumentIcon: vi.fn(),
			activeDocumentHasIcon: false,
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "remove-document-icon");
		expect(cmd).toBeUndefined();
		expect(config.onRemoveDocumentIcon).not.toHaveBeenCalled();
	});

	it("does not expose an executable metadata icon action", () => {
		const onSetDocumentIcon = vi.fn();
		const config = makeConfig({ onSetDocumentIcon });
		const { result } = renderHook(() => useCommandRegistry(config));
		expect(findCommand(result.current, "set-document-icon")).toBeUndefined();
		expect(onSetDocumentIcon).not.toHaveBeenCalled();
	});

	it("omits knowledge type changes even with a retarget callback", () => {
		const onChangeDocumentType = vi.fn();
		const config = makeConfig({ onChangeDocumentType });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "change-document-type");

		expect(cmd).toBeUndefined();
		expect(config.onChangeDocumentType).not.toHaveBeenCalled();
	});

	it("exposes command palette actions for changing the focused editor block type", () => {
		const onTurnCurrentBlockInto = vi.fn();
		const config = makeConfig({ onTurnCurrentBlockInto });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(
			result.current,
			"turn-current-block-into-heading-2",
		);

		expect(cmd).toMatchObject({
			enabled: true,
			group: "Document",
			label: "Turn Current Block into Heading 2",
		});
		expect(cmd?.keywords).toEqual(
			expect.arrayContaining(["block", "convert", "heading", "turn into"]),
		);
		expect(
			findCommand(result.current, "turn-current-block-into-code-block")
				?.shortcut,
		).toBe(formatShortcutDisplay({ display: "⌘⇧`" }));

		cmd?.execute();

		expect(onTurnCurrentBlockInto).toHaveBeenCalledWith(
			expect.objectContaining({
				key: "heading-2",
				props: { level: 2 },
				type: "heading",
			}),
		);
	});

	it("disables focused block type commands outside markdown notes", () => {
		const config = makeConfig({
			activeTabPath: "/vault/Attachments/photo.png",
			entries: [
				{
					path: "/vault/Attachments/photo.png",
					title: "photo.png",
					fileKind: "binary",
				},
			],
			onTurnCurrentBlockInto: vi.fn(),
		});
		const { result } = renderHook(() => useCommandRegistry(config));

		expect(
			findCommand(result.current, "turn-current-block-into-heading-2")?.enabled,
		).toBe(false);
	});

	it("enables Move Note to Folder only when another folder destination exists", () => {
		const onMoveDocumentToFolder = vi.fn();
		const { result, rerender } = renderHook(
			(props) => useCommandRegistry(props),
			{
				initialProps: makeConfig({
					onMoveDocumentToFolder,
					canMoveDocumentToFolder: true,
				}),
			},
		);

		expect(findCommand(result.current, "move-document-to-folder")?.enabled).toBe(
			true,
		);
		requireCommand(
			findCommand(result.current, "move-document-to-folder"),
		).execute();
		expect(onMoveDocumentToFolder).toHaveBeenCalledOnce();

		rerender(
			makeConfig({
				onMoveDocumentToFolder,
				canMoveDocumentToFolder: false,
			}),
		);
		expect(findCommand(result.current, "move-document-to-folder")?.enabled).toBe(
			false,
		);
	});

	it("includes restore deleted note command when provided", () => {
		const config = makeConfig({
			onRestoreDeletedDocument: vi.fn(),
			canRestoreDeletedDocument: true,
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "restore-deleted-document");
		expect(cmd).toBeDefined();
		expect(requireCommand(cmd).enabled).toBe(true);
	});

	it("disables restore deleted note when there is no deleted preview", () => {
		const config = makeConfig({
			onRestoreDeletedDocument: vi.fn(),
			canRestoreDeletedDocument: false,
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "restore-deleted-document");
		expect(requireCommand(cmd).enabled).toBe(false);
	});

	it("omits Inbox column customization even when its action is available", () => {
		const onCustomizeDocumentListColumns = vi.fn();
		const config = makeConfig({
			selection: { kind: "filter", filter: "inbox" },
			onCustomizeDocumentListColumns,
			canCustomizeDocumentListColumns: true,
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "customize-document-list-columns");
		expect(cmd).toBeUndefined();
		expect(config.onCustomizeDocumentListColumns).not.toHaveBeenCalled();
	});

	it("omits knowledge column customization in the all-files view", () => {
		const config = makeConfig({
			selection: { kind: "filter", filter: "all" },
			onCustomizeDocumentListColumns: vi.fn(),
			canCustomizeDocumentListColumns: true,
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "customize-document-list-columns");
		expect(cmd).toBeUndefined();
		expect(config.onCustomizeDocumentListColumns).not.toHaveBeenCalled();
	});

	it("omits knowledge column customization outside supported views", () => {
		const config = makeConfig({
			selection: { kind: "sectionGroup", type: "Book" },
			onCustomizeDocumentListColumns: vi.fn(),
			canCustomizeDocumentListColumns: false,
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "customize-document-list-columns");
		expect(cmd).toBeUndefined();
		expect(config.onCustomizeDocumentListColumns).not.toHaveBeenCalled();
	});

	it("does not expose metadata organization or archive shortcuts", () => {
		const config = makeConfig();
		const { result } = renderHook(() => useCommandRegistry(config));
		expect(findCommand(result.current, "toggle-organized")).toBeUndefined();
		expect(findCommand(result.current, "archive-document")).toBeUndefined();
	});

	it("exposes undo and redo commands only when action history has entries", () => {
		const onUndo = vi.fn();
		const onRedo = vi.fn();
		const { result, rerender } = renderHook(
			(props) => useCommandRegistry(props),
			{
				initialProps: makeConfig({
					onUndo,
					onRedo,
					canUndo: true,
					canRedo: false,
					undoLabel: "Archive Note",
					redoLabel: null,
				}),
			},
		);

		expect(findCommand(result.current, "undo-action")).toMatchObject({
			enabled: true,
			label: "Undo Archive Note",
			shortcut: formatShortcutDisplay({ display: "⌘Z" }),
		});
		expect(findCommand(result.current, "redo-action")).toMatchObject({
			enabled: false,
			label: "Redo",
			shortcut: formatShortcutDisplay({ display: "⌘⇧Z" }),
		});

		findCommand(result.current, "undo-action")?.execute();
		expect(onUndo).toHaveBeenCalledOnce();

		rerender(
			makeConfig({
				onUndo,
				onRedo,
				canUndo: false,
				canRedo: true,
				undoLabel: null,
				redoLabel: "Archive Note",
			}),
		);

		expect(findCommand(result.current, "undo-action")?.enabled).toBe(false);
		expect(findCommand(result.current, "redo-action")).toMatchObject({
			enabled: true,
			label: "Redo Archive Note",
		});
	});

	it("removes AI commands when AI features are disabled", () => {
		const config = makeConfig({
			aiFeaturesEnabled: false,
			onToggleAIChat: vi.fn(),
			onOpenAiAgents: vi.fn(),
			aiAgentsStatus: {
				claude_code: { status: "installed", version: "1.0.0" },
				codex: { status: "missing", version: null },
				copilot: { status: "missing", version: null },
				opencode: { status: "missing", version: null },
				pi: { status: "missing", version: null },
				antigravity: { status: "missing", version: null },
				kiro: { status: "missing", version: null },
				hermes: { status: "missing", version: null },
			},
			selectedAiAgent: "claude_code",
		});
		const { result } = renderHook(() => useCommandRegistry(config));

		expect(findCommand(result.current, "toggle-ai-panel")).toBeUndefined();
		expect(findCommand(result.current, "new-ai-chat")).toBeUndefined();
		expect(findCommand(result.current, "open-ai-agents")).toBeUndefined();
	});

	it("exposes active file actions without the retired metadata deep link", () => {
		const onRevealActiveFile = vi.fn();
		const onCopyActiveFilePath = vi.fn();
		const onCopyActiveDeepLink = vi.fn();
		const onExportDocumentAsPdf = vi.fn();
		const config = makeConfig({
			activeTabPath: "/vault/current.md",
			entries: [
				{ path: "/vault/current.md", title: "Current", fileKind: "markdown" },
			],
			onRevealActiveFile,
			onCopyActiveFilePath,
			onCopyActiveDeepLink,
			onExportDocumentAsPdf,
		});
		const { result } = renderHook(() => useCommandRegistry(config));

		expect(findCommand(result.current, "reveal-active-file")).toMatchObject({
			enabled: true,
			group: "Document",
			label: "Reveal in Finder",
		});
		expect(findCommand(result.current, "copy-active-file-path")).toMatchObject({
			enabled: true,
			group: "Document",
			label: "Copy File Path",
		});
		expect(findCommand(result.current, "copy-active-deep-link")).toBeUndefined();
		expect(findCommand(result.current, "export-document-pdf")).toMatchObject({
			enabled: true,
			group: "Document",
			label: "Export PDF…",
		});

		requireCommand(findCommand(result.current, "reveal-active-file")).execute();
		requireCommand(
			findCommand(result.current, "copy-active-file-path"),
		).execute();
		requireCommand(findCommand(result.current, "export-document-pdf")).execute();

		expect(onRevealActiveFile).toHaveBeenCalledWith("/vault/current.md");
		expect(onCopyActiveFilePath).toHaveBeenCalledWith("/vault/current.md");
		expect(onCopyActiveDeepLink).not.toHaveBeenCalled();
		expect(onExportDocumentAsPdf).toHaveBeenCalledOnce();
	});

	it("only enables file-kind specific actions for supported active files", () => {
		const onOpenActiveFileExternal = vi.fn();
		const onExportDocumentAsPdf = vi.fn();
		const { result, rerender } = renderHook(
			(props) => useCommandRegistry(props),
			{
				initialProps: makeConfig({
					activeTabPath: "/vault/current.md",
					entries: [
						{
							path: "/vault/current.md",
							title: "Current",
							fileKind: "markdown",
						},
					],
					onOpenActiveFileExternal,
					onExportDocumentAsPdf,
				}),
			},
		);

		expect(
			findCommand(result.current, "open-active-file-external")?.enabled,
		).toBe(false);
		expect(findCommand(result.current, "export-document-pdf")?.enabled).toBe(true);

		rerender(
			makeConfig({
				activeTabPath: "/vault/Attachments/photo.png",
				entries: [
					{
						path: "/vault/Attachments/photo.png",
						title: "photo.png",
						fileKind: "binary",
					},
				],
				onOpenActiveFileExternal,
				onExportDocumentAsPdf,
			}),
		);

		const command = requireCommand(
			findCommand(result.current, "open-active-file-external"),
		);
		expect(command.enabled).toBe(true);
		expect(findCommand(result.current, "export-document-pdf")?.enabled).toBe(false);
		command.execute();
		expect(onOpenActiveFileExternal).toHaveBeenCalledWith(
			"/vault/Attachments/photo.png",
		);
	});
});
