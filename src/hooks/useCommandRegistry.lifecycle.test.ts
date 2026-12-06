import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useCommandRegistry } from "./useCommandRegistry";
import {
	findCommand,
	makeConfig,
	requireCommand,
} from "./useCommandRegistry.testUtils";

describe("install-mcp command", () => {
	it("is enabled when mcpStatus is not_installed and handler provided", () => {
		const config = makeConfig({
			mcpStatus: "not_installed",
			onInstallMcp: vi.fn(),
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "install-mcp");
		expect(cmd).toBeDefined();
		expect(requireCommand(cmd).enabled).toBe(true);
		expect(requireCommand(cmd).label).toBe("Set Up External AI Tools…");
	});

	it("is enabled when mcpStatus is installed and handler provided (manage use case)", () => {
		const config = makeConfig({
			mcpStatus: "installed",
			onInstallMcp: vi.fn(),
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "install-mcp");
		expect(requireCommand(cmd).enabled).toBe(true);
		expect(requireCommand(cmd).label).toBe("Manage External AI Tools…");
	});

	it("is enabled even when mcpStatus is checking", () => {
		const config = makeConfig({ mcpStatus: "checking", onInstallMcp: vi.fn() });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "install-mcp");
		expect(requireCommand(cmd).enabled).toBe(true);
	});

	it("is enabled even when no handler provided", () => {
		const config = makeConfig({ mcpStatus: "not_installed" });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "install-mcp");
		expect(requireCommand(cmd).enabled).toBe(true);
	});

	it("has setup keywords for discoverability", () => {
		const config = makeConfig({
			mcpStatus: "installed",
			onInstallMcp: vi.fn(),
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "install-mcp");
		expect(requireCommand(cmd).keywords).toContain("setup");
		expect(requireCommand(cmd).keywords).toContain("external");
		expect(requireCommand(cmd).keywords).toContain("mcp");
		expect(requireCommand(cmd).keywords).toContain("cursor");
	});

	it("executes onInstallMcp callback", () => {
		const onInstallMcp = vi.fn();
		const config = makeConfig({ mcpStatus: "installed", onInstallMcp });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "install-mcp");
		requireCommand(cmd).execute();
		expect(onInstallMcp).toHaveBeenCalled();
	});

	it("is in Settings group", () => {
		const config = makeConfig({
			mcpStatus: "installed",
			onInstallMcp: vi.fn(),
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "install-mcp");
		expect(requireCommand(cmd).group).toBe("Settings");
	});
});

describe("reload-folder command", () => {
	it("is present in Settings group", () => {
		const config = makeConfig({ onReloadFolder: vi.fn() });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "reload-folder");
		expect(cmd).toBeDefined();
		expect(requireCommand(cmd).group).toBe("Settings");
		expect(requireCommand(cmd).label).toBe("Reload Folder");
	});

	it("is enabled when onReloadFolder is provided", () => {
		const config = makeConfig({ onReloadFolder: vi.fn() });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "reload-folder");
		expect(requireCommand(cmd).enabled).toBe(true);
	});

	it("is disabled when onReloadFolder is not provided", () => {
		const config = makeConfig();
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "reload-folder");
		expect(requireCommand(cmd).enabled).toBe(false);
	});

	it("executes onReloadFolder callback", () => {
		const onReloadFolder = vi.fn();
		const config = makeConfig({ onReloadFolder });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "reload-folder");
		requireCommand(cmd).execute();
		expect(onReloadFolder).toHaveBeenCalled();
	});

	it("has searchable keywords", () => {
		const config = makeConfig({ onReloadFolder: vi.fn() });
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "reload-folder");
		expect(requireCommand(cmd).keywords).toContain("reload");
		expect(requireCommand(cmd).keywords).toContain("refresh");
		expect(requireCommand(cmd).keywords).toContain("rescan");
	});

	it("builds explicit AI agent switch commands for installed alternatives", () => {
		const onSetDefaultAiAgent = vi.fn();
		const config = makeConfig({
			aiAgentsStatus: {
				claude_code: { status: "installed", version: "1.0.20" },
				codex: { status: "installed", version: "0.37.0" },
				copilot: { status: "installed", version: "1.0.58" },
				opencode: { status: "installed", version: "0.3.1" },
				pi: { status: "installed", version: "0.70.2" },
				antigravity: { status: "installed", version: "0.5.1" },
				kiro: { status: "missing", version: null },
				hermes: { status: "missing", version: null },
			},
			selectedAiAgent: "claude_code",
			onSetDefaultAiAgent,
		});
		const { result } = renderHook(() => useCommandRegistry(config));
		const cmd = findCommand(result.current, "switch-ai-agent-codex");

		expect(cmd).toBeDefined();
		expect(requireCommand(cmd).label).toBe("Switch AI Agent to Codex");
		expect(
			findCommand(result.current, "switch-ai-agent-copilot"),
		).toBeDefined();
		expect(
			findCommand(result.current, "switch-ai-agent-opencode"),
		).toBeDefined();
		expect(findCommand(result.current, "switch-ai-agent-pi")).toBeDefined();
		expect(
			findCommand(result.current, "switch-ai-agent-antigravity"),
		).toBeDefined();

		requireCommand(cmd).execute();
		expect(onSetDefaultAiAgent).toHaveBeenCalledWith("codex");
		expect(
			findCommand(result.current, "switch-default-ai-agent"),
		).toBeUndefined();
	});

	it("omits explicit AI switch commands when no alternate installed agent exists", () => {
		const config = makeConfig({
			aiAgentsStatus: {
				claude_code: { status: "installed", version: "1.0.20" },
				codex: { status: "missing", version: null },
				copilot: { status: "missing", version: null },
				opencode: { status: "missing", version: null },
				pi: { status: "missing", version: null },
				antigravity: { status: "missing", version: null },
				kiro: { status: "missing", version: null },
				hermes: { status: "missing", version: null },
			},
			selectedAiAgent: "claude_code",
			onSetDefaultAiAgent: vi.fn(),
		});
		const { result } = renderHook(() => useCommandRegistry(config));

		expect(
			findCommand(result.current, "switch-ai-agent-codex"),
		).toBeUndefined();
		expect(
			findCommand(result.current, "switch-ai-agent-copilot"),
		).toBeUndefined();
		expect(
			findCommand(result.current, "switch-ai-agent-opencode"),
		).toBeUndefined();
		expect(findCommand(result.current, "switch-ai-agent-pi")).toBeUndefined();
		expect(
			findCommand(result.current, "switch-ai-agent-antigravity"),
		).toBeUndefined();
		expect(
			findCommand(result.current, "switch-default-ai-agent"),
		).toBeUndefined();
	});
});
