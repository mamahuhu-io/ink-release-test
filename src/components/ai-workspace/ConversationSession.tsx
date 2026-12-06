import { useEffect } from "react";
import { CaretDown, GearSix } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { AiAgentId } from "../../lib/aiAgents";
import {
	resolveAiTargetReadiness,
	targetAgent,
	type AiTarget,
} from "../../lib/aiTargets";
import {
	aiAgentPermissionModeLabels,
	type AiAgentPermissionMode,
} from "../../lib/aiAgentPermissionMode";
import { translate, type AppLocale } from "../../lib/i18n";
import type {
	modelOptionsForAgent,
	AiAgentModelCatalog,
} from "../../lib/aiAgentModels";
import {
	resolveAgentModelSelection,
	useAiAgentModelActions,
} from "../../hooks/useAiAgentModelSelection";
import { AiPanelView } from "../AiPanel";
import { AiConversationSessionLayout } from "../AiConversationSessionLayout";
import { GuidanceWarning, WorkspaceHeader } from "../AiWorkspaceChrome";
import { AiTargetModelPicker } from "../AiAgentModelPicker";
import { useAiPanelController } from "../useAiPanelController";
import type { AiWorkspaceTargetGroups } from "../aiWorkspaceTargetGroups";
import { canArchiveConversation } from "../aiWorkspaceConversations";
import {
	activeContextForSession,
	useGeneratedConversationTitle,
	type ConversationSessionProps,
	type ConversationSessionViewProps,
} from "./workspaceConversationModel";
function PermissionPicker({
	compact = false,
	disabled,
	locale,
	permissionMode,
	side = "bottom",
	targetKind,
	onChange,
}: {
	compact?: boolean;
	disabled: boolean;
	locale: AppLocale;
	permissionMode: AiAgentPermissionMode;
	side?: "bottom" | "top";
	targetKind: AiTarget["kind"];
	onChange: (mode: AiAgentPermissionMode) => void;
}) {
	if (targetKind === "api_model") {
		return (
			<Button
				type="button"
				variant={compact ? "ghost" : "outline"}
				size={compact ? "xs" : "sm"}
				disabled
				className="rounded-full px-2 text-[12px] text-muted-foreground"
			>
				{translate(locale, "ai.panel.mode.chat")}
			</Button>
		);
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					variant={compact ? "ghost" : "outline"}
					size={compact ? "xs" : "sm"}
					className={cn(
						"justify-between text-muted-foreground hover:text-foreground",
						compact ? "rounded-full px-2 text-[12px]" : "gap-2",
					)}
					disabled={disabled}
					aria-label={translate(locale, "ai.workspace.permissionMode")}
					data-testid="ai-workspace-permission-trigger"
				>
					{aiAgentPermissionModeLabels(permissionMode, locale).control}
					<CaretDown size={compact ? 12 : 13} />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" side={side} className="min-w-[180px]">
				{(["safe", "power_user"] as const).map((mode) => (
					<DropdownMenuItem key={mode} onSelect={() => onChange(mode)}>
						{aiAgentPermissionModeLabels(mode, locale).control}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function ConversationComposerControls(options: {
	catalog: AiAgentModelCatalog;
	catalogReady: boolean;
	disabled: boolean;
	groups: AiWorkspaceTargetGroups;
	locale: AppLocale;
	onOpenAiSettings?: () => void;
	onPermissionModeChange: (mode: AiAgentPermissionMode) => void;
	onSelectModel: (agentId: AiAgentId, modelId: string) => void;
	onSelectTarget: (targetId: string) => void;
	permissionMode: AiAgentPermissionMode;
	side: "bottom" | "top";
	target: AiTarget;
	modelOptions: ReturnType<typeof modelOptionsForAgent>;
	selectedModelId: string;
}) {
	const {
		catalog,
		catalogReady,
		disabled,
		groups,
		locale,
		onOpenAiSettings,
		onPermissionModeChange,
		onSelectModel,
		onSelectTarget,
		permissionMode,
		side,
		target,
		modelOptions,
		selectedModelId,
	} = options;
	return (
		<div
			className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden"
			data-testid="ai-workspace-composer-controls"
		>
			<AiTargetModelPicker
				catalog={catalog}
				catalogReady={catalogReady}
				disabled={disabled}
				groups={groups}
				locale={locale}
				modelOptions={modelOptions}
				onSelectAgentModel={onSelectModel}
				onSelectTarget={onSelectTarget}
				selectedModelId={selectedModelId}
				selectedTarget={target}
				side={side}
			/>
			<div className="flex shrink-0 items-center gap-1">
				<PermissionPicker
					compact
					disabled={disabled}
					locale={locale}
					permissionMode={permissionMode}
					side={side}
					targetKind={target.kind}
					onChange={onPermissionModeChange}
				/>
				{onOpenAiSettings && (
					<Button
						type="button"
						variant="ghost"
						size="icon-xs"
						className="text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground"
						aria-label={translate(locale, "ai.workspace.settings")}
						title={translate(locale, "ai.workspace.settings")}
						onClick={onOpenAiSettings}
						data-testid="ai-workspace-composer-settings"
					>
						<GearSix size={16} weight="regular" />
					</Button>
				)}
			</div>
		</div>
	);
}

function ConversationWorkspaceHeader(
	options: Pick<
		ConversationSessionProps,
		| "conversation"
		| "locale"
		| "mode"
		| "onArchive"
		| "onClose"
		| "onDock"
		| "onOpenAiSettings"
		| "onPopOut"
	>,
) {
	const {
		conversation,
		locale,
		mode,
		onArchive,
		onClose,
		onDock,
		onOpenAiSettings,
		onPopOut,
	} = options;
	if (mode === "side") return null;

	return (
		<WorkspaceHeader
			archiveDisabled={!canArchiveConversation(conversation)}
			conversation={conversation}
			locale={locale}
			mode={mode}
			onArchive={onArchive}
			onClose={onClose}
			onDock={onDock}
			onOpenAiSettings={onOpenAiSettings}
			onPopOut={onPopOut}
		/>
	);
}

function conversationPanel(options: ConversationSessionViewProps) {
	return (
		<AiPanelView
			controller={options.controller}
			defaultAiAgent={targetAgent(options.target)}
			defaultAiAgentReadiness={options.targetReadiness.readiness}
			defaultAiAgentReady={options.targetReadiness.ready}
			defaultAiTarget={options.target}
			entries={options.context.entries}
			activeEntry={options.context.activeEntry}
			composerControls={options.composerControls}
			interactive={options.active}
			locale={options.locale}
			onClose={options.onClose}
			onForkMessage={options.onForkMessage}
			onMessageHistoryScrollStateChange={
				options.active ? options.onMessageHistoryScrollStateChange : undefined
			}
			onOpenDocument={options.onOpenDocument}
			onSendPrompt={() => options.onPromptSubmitted(options.conversation.id)}
			onQueuedPromptTarget={options.onSelectTarget}
			onUnsupportedAiPaste={options.onUnsupportedAiPaste}
			showHeader={false}
			showLeftBorder={false}
			surface={options.mode === "side" ? "sidebar" : "default"}
			targetId={options.target.id}
		/>
	);
}

function conversationHeader(options: ConversationSessionViewProps) {
	return (
		<ConversationWorkspaceHeader
			conversation={options.conversation}
			locale={options.locale}
			mode={options.mode}
			onArchive={options.onArchive}
			onClose={options.onClose}
			onDock={options.onDock}
			onOpenAiSettings={options.onOpenAiSettings}
			onPopOut={options.onPopOut}
		/>
	);
}

function conversationGuidance(options: ConversationSessionViewProps) {
	return (
		<GuidanceWarning
			locale={options.locale}
			onRestore={options.onRestoreAiGuidance}
			status={options.aiGuidanceStatus}
		/>
	);
}

function ConversationSessionView(options: ConversationSessionViewProps) {
	return (
		<AiConversationSessionLayout
			active={options.active}
			conversationId={options.conversation.id}
			header={conversationHeader(options)}
			guidance={conversationGuidance(options)}
			panel={conversationPanel(options)}
		/>
	);
}

function controllerOptions(
	options: ConversationSessionProps,
	context: ReturnType<typeof activeContextForSession>,
	model: ReturnType<typeof resolveAgentModelSelection>,
	readiness: ReturnType<typeof resolveAiTargetReadiness>,
) {
	return {
		documentRootPath: options.documentRootPath,
		documentRootPaths: options.documentRootPaths,
		defaultAiAgent: targetAgent(options.target),
		defaultAiTarget: options.target,
		defaultAiAgentReady: readiness.ready,
		defaultAiAgentReadiness: readiness.readiness,
		activeEntry: context.activeEntry,
		activeDocumentContent: context.activeDocumentContent,
		entries: context.entries,
		openTabs: context.openTabs,
		documentList: context.documentList,
		documentListFilter: context.documentListFilter,
		locale: options.locale,
		model: model.streamModelId,
		onOpenDocument: options.onOpenDocument,
		onFileCreated: options.onFileCreated,
		onFileModified: options.onFileModified,
		onDocumentFilesChanged: options.onDocumentFilesChanged,
		sessionId: options.conversation.id,
	};
}

function useConversationSessionState(options: ConversationSessionProps) {
	const context = activeContextForSession(options);
	const targetReadiness = resolveAiTargetReadiness(
		options.target,
		options.aiAgentsStatus,
		{
			readyFallbackTargetId: options.readyFallbackTargetId,
			readyFallbackTargetReady: options.defaultAiAgentReady,
		},
	);
	const modelSelection = resolveAgentModelSelection({
		agentId: options.target.kind === "agent" ? options.target.agent : null,
		catalog: options.modelCatalog,
		defaultLabel: translate(options.locale, "ai.workspace.modelDefault"),
		ready: options.modelCatalogReady,
		selectedModelId: options.conversation.modelId,
	});
	const controller = useAiPanelController(
		controllerOptions(options, context, modelSelection, targetReadiness),
	);
	const running =
		controller.agent.status === "thinking" ||
		controller.agent.status === "tool-executing";
	const handleModelChange = useAiAgentModelActions({
		addLocalMarker: controller.agent.addLocalMarker,
		disabled: running,
		fallbackMessage: translate(options.locale, "ai.workspace.modelUnavailable"),
		onSelectModel: options.onSelectModel,
		selection: modelSelection,
		surface: options.mode,
	});
	const { onStatusChange, conversation } = options;
	useEffect(() => {
		onStatusChange(conversation.id, controller.agent.status);
	}, [conversation.id, controller.agent.status, onStatusChange]);
	useGeneratedConversationTitle({
		...options,
		messages: controller.agent.messages,
		permissionMode: controller.permissionMode,
	});
	return {
		context,
		controller,
		running,
		modelSelection,
		handleModelChange,
		targetReadiness,
	};
}

function SessionComposerControls({
	options,
	state,
}: {
	options: ConversationSessionProps;
	state: ReturnType<typeof useConversationSessionState>;
}) {
	return (
		<ConversationComposerControls
			catalog={options.modelCatalog}
			catalogReady={options.modelCatalogReady}
			disabled={state.running}
			groups={options.groups}
			locale={options.locale}
			onOpenAiSettings={options.onOpenAiSettings}
			onPermissionModeChange={state.controller.handlePermissionModeChange}
			onSelectModel={state.handleModelChange}
			onSelectTarget={options.onSelectTarget}
			permissionMode={state.controller.permissionMode}
			side={options.mode === "window" ? "bottom" : "top"}
			target={options.target}
			modelOptions={state.modelSelection.options}
			selectedModelId={state.modelSelection.selectedId}
		/>
	);
}

export function ConversationSession(options: ConversationSessionProps) {
	const state = useConversationSessionState(options);
	return (
		<ConversationSessionView
			active={options.active}
			composerControls={
				<SessionComposerControls options={options} state={state} />
			}
			context={state.context}
			controller={state.controller}
			conversation={options.conversation}
			locale={options.locale}
			mode={options.mode}
			onArchive={options.onArchive}
			onClose={options.onClose}
			onDock={options.onDock}
			onForkMessage={options.onForkMessage}
			onMessageHistoryScrollStateChange={
				options.onMessageHistoryScrollStateChange
			}
			onOpenAiSettings={options.onOpenAiSettings}
			onOpenDocument={options.onOpenDocument}
			onPopOut={options.onPopOut}
			onPromptSubmitted={options.onPromptSubmitted}
			onRestoreAiGuidance={options.onRestoreAiGuidance}
			onUnsupportedAiPaste={options.onUnsupportedAiPaste}
			onSelectTarget={options.onSelectTarget}
			target={options.target}
			targetReadiness={state.targetReadiness}
			aiGuidanceStatus={options.aiGuidanceStatus}
		/>
	);
}
