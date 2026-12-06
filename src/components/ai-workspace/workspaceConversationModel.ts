import { useEffect, useRef, type ReactNode } from "react";
import type {
	AiAgentId,
	AiAgentReadiness,
	AiAgentsStatus,
} from "../../lib/aiAgents";
import {
	resolveAiTargetReadiness,
	type AiModelProvider,
	type AiTarget,
} from "../../lib/aiTargets";
import type { AiAgentPermissionMode } from "../../lib/aiAgentPermissionMode";
import type { AiGuidanceStatus } from "../../lib/aiGuidance";
import type { AppLocale } from "../../lib/i18n";
import type { AiAgentModelCatalog } from "../../lib/aiAgentModels";
import type { AgentStatus, AiAgentMessage } from "../../hooks/useCliAiAgent";
import type { AiWorkspaceConversationSetting } from "../../types";
import type { DocumentListItem } from "../../utils/ai-context";
import type { FileEntry } from "../../types";
import type { GenerateAiConversationTitleRequest } from "../../utils/aiConversationTitle";
import type { useAiPanelController } from "../useAiPanelController";
import type { AiWorkspaceTargetGroups } from "../aiWorkspaceTargetGroups";
import type { AiConversation } from "../aiWorkspaceConversations";
import type { AiWorkspaceMode } from "../aiWorkspaceSizing";
export interface AiWorkspaceProps {
	activeEntry?: FileEntry | null;
	activeDocumentContent?: string | null;
	aiAgentsStatus: AiAgentsStatus;
	aiModelProviders?: AiModelProvider[];
	conversationSettings?: AiWorkspaceConversationSetting[] | null;
	conversationSettingsReady?: boolean;
	defaultAiAgent?: AiAgentId;
	defaultAiAgentReadiness?: AiAgentReadiness;
	defaultAiAgentReady?: boolean;
	defaultAiTarget?: AiTarget;
	entries?: FileEntry[];
	initialActiveConversationId?: string;
	locale?: AppLocale;
	mode?: "docked" | "side" | "window";
	documentList?: DocumentListItem[];
	documentListFilter?: { type: string | null; query: string };
	onActiveConversationChange?: (id: string) => void;
	onActiveTargetChange?: (target: AiTarget) => void;
	onClose: () => void;
	onConversationSettingsChange?: (
		conversations: AiWorkspaceConversationSetting[],
	) => void;
	onDock?: () => void;
	onFileCreated?: (relativePath: string) => void;
	onFileModified?: (relativePath: string) => void;
	onOpenAiSettings?: () => void;
	onOpenDocument?: (path: string) => void;
	onPopOut?: (context?: { activeConversationId?: string }) => void;
	onRestoreAiGuidance?: () => void;
	onUnsupportedAiPaste?: (message: string) => void;
	onDocumentFilesChanged?: () => void;
	open: boolean;
	openTabs?: FileEntry[];
	aiGuidanceStatus?: AiGuidanceStatus;
	documentRootPath: string;
	documentRootPaths?: string[];
}

export type ConversationSessionProps = {
	active: boolean;
	activeEntry?: FileEntry | null;
	activeDocumentContent?: string | null;
	aiAgentsStatus: AiAgentsStatus;
	conversation: AiConversation;
	defaultAiAgentReady: boolean;
	entries?: FileEntry[];
	groups: AiWorkspaceTargetGroups;
	locale: AppLocale;
	mode: AiWorkspaceMode;
	documentList?: DocumentListItem[];
	documentListFilter?: { type: string | null; query: string };
	onArchive: () => void;
	onClose: () => void;
	onDock?: () => void;
	onFileCreated?: (relativePath: string) => void;
	onFileModified?: (relativePath: string) => void;
	onForkMessage?: (messageId: string) => void;
	onMessageHistoryScrollStateChange?: (scrolled: boolean) => void;
	onOpenAiSettings?: () => void;
	onOpenDocument?: (path: string) => void;
	onPopOut?: () => void;
	onRestoreAiGuidance?: () => void;
	onSelectModel: (modelId: string | null) => void;
	onSelectTarget: (targetId: string) => void;
	onStatusChange: (id: string, status: AgentStatus) => void;
	onPromptSubmitted: (id: string) => void;
	onTitleFromAnswer: (
		request: GenerateAiConversationTitleRequest & { id: string },
	) => void;
	onUnsupportedAiPaste?: (message: string) => void;
	onDocumentFilesChanged?: () => void;
	openTabs?: FileEntry[];
	readyFallbackTargetId: string;
	target: AiTarget;
	modelCatalog: AiAgentModelCatalog;
	modelCatalogReady: boolean;
	aiGuidanceStatus?: AiGuidanceStatus;
	documentRootPath: string;
	documentRootPaths?: string[];
};

function firstCompletedAssistantMessage(
	messages: AiAgentMessage[],
): AiAgentMessage | undefined {
	return messages.find(
		(message) =>
			!message.localMarker &&
			!message.isStreaming &&
			!!message.userMessage.trim() &&
			!!message.response?.trim(),
	);
}

function completedMessageTitleSource(messages: AiAgentMessage[]) {
	const message = firstCompletedAssistantMessage(messages);
	const prompt = message?.userMessage.trim();
	const assistantResponse = message?.response?.trim();
	if (!message || !prompt || !assistantResponse) return null;
	return { message, prompt, assistantResponse };
}

export function useGeneratedConversationTitle(options: {
	aiAgentsStatus: AiAgentsStatus;
	conversation: AiConversation;
	defaultAiAgentReady: boolean;
	messages: AiAgentMessage[];
	onTitleFromAnswer: (
		request: GenerateAiConversationTitleRequest & { id: string },
	) => void;
	permissionMode: AiAgentPermissionMode;
	readyFallbackTargetId: string;
	target: AiTarget;
	documentRootPath: string;
	documentRootPaths?: string[];
}) {
	const {
		aiAgentsStatus,
		conversation,
		defaultAiAgentReady,
		messages,
		onTitleFromAnswer,
		permissionMode,
		readyFallbackTargetId,
		target,
		documentRootPath,
		documentRootPaths,
	} = options;
	const requestedTitleKeysRef = useRef(new Set<string>());

	useEffect(() => {
		if (!conversation.usesDefaultTitle) return;

		const titleSource = completedMessageTitleSource(messages);
		if (!titleSource) return;
		const { message: firstMessage, prompt, assistantResponse } = titleSource;

		const titleKey = `${conversation.id}:${firstMessage.id ?? prompt}`;
		if (requestedTitleKeysRef.current.has(titleKey)) return;
		requestedTitleKeysRef.current.add(titleKey);

		onTitleFromAnswer({
			assistantResponse,
			id: conversation.id,
			permissionMode,
			prompt,
			target,
			targetReady: resolveAiTargetReadiness(target, aiAgentsStatus, {
				readyFallbackTargetId,
				readyFallbackTargetReady: defaultAiAgentReady,
			}).ready,
			documentRootPath,
			documentRootPaths,
		});
	}, [
		aiAgentsStatus,
		conversation.id,
		conversation.usesDefaultTitle,
		defaultAiAgentReady,
		messages,
		onTitleFromAnswer,
		permissionMode,
		readyFallbackTargetId,
		target,
		documentRootPath,
		documentRootPaths,
	]);
}

export interface ConversationSessionContext {
	activeEntry: FileEntry | null;
	activeDocumentContent: string | null;
	entries?: FileEntry[];
	documentList?: DocumentListItem[];
	documentListFilter?: { type: string | null; query: string };
	openTabs?: FileEntry[];
}

export function activeContextForSession({
	active,
	activeEntry,
	activeDocumentContent,
	entries,
	documentList,
	documentListFilter,
	openTabs,
}: Pick<
	ConversationSessionProps,
	| "active"
	| "activeEntry"
	| "activeDocumentContent"
	| "entries"
	| "documentList"
	| "documentListFilter"
	| "openTabs"
>): ConversationSessionContext {
	if (!active) {
		return {
			activeEntry: null,
			activeDocumentContent: null,
		};
	}

	return {
		activeEntry: activeEntry ?? null,
		activeDocumentContent: activeDocumentContent ?? null,
		entries,
		documentList,
		documentListFilter,
		openTabs,
	};
}

export interface ConversationSessionViewProps {
	active: boolean;
	composerControls: ReactNode;
	context: ConversationSessionContext;
	controller: ReturnType<typeof useAiPanelController>;
	conversation: AiConversation;
	locale: AppLocale;
	mode: AiWorkspaceMode;
	onArchive: () => void;
	onClose: () => void;
	onDock?: () => void;
	onForkMessage?: (messageId: string) => void;
	onMessageHistoryScrollStateChange?: (scrolled: boolean) => void;
	onOpenAiSettings?: () => void;
	onOpenDocument?: (path: string) => void;
	onPopOut?: () => void;
	onPromptSubmitted: (id: string) => void;
	onRestoreAiGuidance?: () => void;
	onSelectTarget: (targetId: string) => void;
	onUnsupportedAiPaste?: (message: string) => void;
	target: AiTarget;
	targetReadiness: { readiness: AiAgentReadiness; ready: boolean };
	aiGuidanceStatus?: AiGuidanceStatus;
}
