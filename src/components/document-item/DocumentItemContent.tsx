import type { ComponentType, SVGAttributes } from "react";
import type { FileEntry, DocumentStatus } from "../../types";
import { cn } from "@/lib/utils";
import {
	FileText,
	File,
	FileDashed,
	FilePdf,
	ImageSquare,
	SpeakerHigh,
	Video,
} from "@phosphor-icons/react";
import { getDisplayDate } from "../../utils/documentListHelpers";
import { formatTimestampForDateDisplay } from "../../utils/dateDisplay";
import { filePreviewKind, type FilePreviewKind } from "../../utils/filePreview";
import { DocumentTitleIcon } from "../DocumentTitleIcon";
import { PropertyChips } from "./PropertyChips";
import { ChangeDocumentContent } from "./ChangeDocumentContent";
import { workspaceForEntry } from "../../utils/workspaces";
import { WorkspaceInitialsBadge } from "../WorkspaceInitialsBadge";
import { useDateDisplayFormat } from "../../hooks/useAppPreferences";
import { getTypeIcon } from "../../utils/documentIcon";
import type { DocumentItemProps } from "../DocumentItem";
type VisibleDocumentStatus = Exclude<DocumentStatus, "clean">;

const DOCUMENT_STATUS_DOT: Record<
	VisibleDocumentStatus,
	{ color: string; testId: string; title: string }
> = {
	pendingSave: {
		color: "var(--accent-green)",
		testId: "pending-save-indicator",
		title: "Saving to disk…",
	},
	unsaved: {
		color: "var(--accent-green)",
		testId: "unsaved-indicator",
		title: "Saving to disk…",
	},
	new: {
		color: "var(--accent-green)",
		testId: "new-indicator",
		title: "New (uncommitted)",
	},
	modified: {
		color: "var(--accent-orange)",
		testId: "modified-indicator",
		title: "Modified (uncommitted)",
	},
};

function hasStatusDot(documentStatus: DocumentStatus): documentStatus is VisibleDocumentStatus {
	return documentStatus !== "clean";
}

function StatusDot({ documentStatus }: { documentStatus: VisibleDocumentStatus }) {
	const dot = Reflect.get(DOCUMENT_STATUS_DOT, documentStatus) as {
		color: string;
		testId: string;
		title: string;
	};
	return (
		<span
			className="mr-1.5 inline-block align-middle"
			style={{
				width: 6,
				height: 6,
				borderRadius: "50%",
				background: dot.color,
				verticalAlign: "middle",
			}}
			data-testid={dot.testId}
			title={dot.title}
		/>
	);
}

function WorkspaceBadge({
	entry,
	allEntries,
}: {
	entry: FileEntry;
	allEntries: FileEntry[];
}) {
	const workspace = workspaceForEntry(entry);
	const hasMultipleWorkspaces =
		new Set(
			allEntries.map((candidate) => candidate.workspace?.alias).filter(Boolean),
		).size > 1;
	if (!workspace || !hasMultipleWorkspaces) return null;
	return (
		<WorkspaceInitialsBadge
			workspace={workspace}
			className="-mr-1.5"
			testId="workspace-badge"
		/>
	);
}

function DocumentTypeIndicator({
	TypeIcon,
	typeColor,
	filePreviewKind,
}: {
	TypeIcon: ComponentType<SVGAttributes<SVGSVGElement>>;
	typeColor: string;
	filePreviewKind?: FilePreviewKind;
}) {
	return (
		<TypeIcon
			width={14}
			height={14}
			className="absolute right-3 top-2.5"
			style={{ color: typeColor }}
			data-testid="type-icon"
			data-file-preview-kind={filePreviewKind}
		/>
	);
}

function DocumentSnippet({ snippet }: { snippet?: string | null }) {
	if (!snippet) return null;

	return (
		<div
			className="text-[12px] leading-[1.5] text-muted-foreground"
			data-testid="document-snippet"
			style={{
				display: "-webkit-box",
				WebkitLineClamp: 2,
				WebkitBoxOrient: "vertical",
				overflow: "hidden",
			}}
		>
			{snippet}
		</div>
	);
}

function DocumentPropertySection({
	entry,
	displayProps,
	allEntries,
	typeEntryMap,
	onClickDocument,
}: {
	entry: FileEntry;
	displayProps: string[];
	allEntries: FileEntry[];
	typeEntryMap: Record<string, FileEntry>;
	onClickDocument: DocumentItemProps["onClickDocument"];
}) {
	if (displayProps.length === 0) return null;

	return (
		<PropertyChips
			entry={entry}
			displayProps={displayProps}
			allEntries={allEntries}
			typeEntryMap={typeEntryMap}
			onOpenDocument={onClickDocument}
		/>
	);
}

function InteractiveDocumentDetails({
	entry,
	documentStatus,
	isSelected,
	displayProps,
	allEntries,
	typeEntryMap,
	onClickDocument,
}: {
	entry: FileEntry;
	documentStatus: DocumentStatus;
	isSelected: boolean;
	displayProps: string[];
	allEntries: FileEntry[];
	typeEntryMap: Record<string, FileEntry>;
	onClickDocument: DocumentItemProps["onClickDocument"];
}) {
	return (
		<>
			<DocumentTitleRow
				entry={entry}
				isBinary={false}
				isSelected={isSelected}
				documentStatus={documentStatus}
			/>
			<DocumentSnippet snippet={entry.snippet} />
			<DocumentPropertySection
				entry={entry}
				displayProps={displayProps}
				allEntries={allEntries}
				typeEntryMap={typeEntryMap}
				onClickDocument={onClickDocument}
			/>
			<DocumentDateRow entry={entry} allEntries={allEntries} />
		</>
	);
}

function resolveDocumentTypeIcon(
	entry: FileEntry,
	customIcon?: string | null,
): ComponentType<SVGAttributes<SVGSVGElement>> {
	const previewKind = filePreviewKind(entry);
	if (previewKind === "image") return ImageSquare;
	if (previewKind === "pdf") return FilePdf;
	if (previewKind === "audio") return SpeakerHigh;
	if (previewKind === "video") return Video;
	if (entry.fileKind && entry.fileKind !== "markdown")
		return getFileKindIcon(entry.fileKind);
	return getTypeIcon(entry.isA, customIcon);
}

function StandardDocumentContent(options: {
	entry: FileEntry;
	isBinary: boolean;
	isUnavailableBinary: boolean;
	documentStatus: DocumentStatus;
	isSelected: boolean;
	typeColor: string;
	displayProps: string[];
	allEntries: FileEntry[];
	typeEntryMap: Record<string, FileEntry>;
	onClickDocument: DocumentItemProps["onClickDocument"];
}) {
	const {
		entry,
		isBinary,
		isUnavailableBinary,
		documentStatus,
		isSelected,
		typeColor,
		displayProps,
		allEntries,
		typeEntryMap,
		onClickDocument,
	} = options;
	const te = typeEntryMap[entry.isA ?? ""];
	const TypeIcon = resolveDocumentTypeIcon(entry, te?.icon);
	const previewKind = filePreviewKind(entry) ?? undefined;

	return (
		<>
			<DocumentTypeIndicator
				TypeIcon={TypeIcon}
				typeColor={typeColor}
				filePreviewKind={previewKind}
			/>
			<div className="space-y-2" data-testid="document-content-stack">
				{isBinary ? (
					<DocumentTitleRow
						entry={entry}
						isBinary={isUnavailableBinary}
						isSelected={isSelected}
						documentStatus={documentStatus}
					/>
				) : (
					<InteractiveDocumentDetails
						entry={entry}
						documentStatus={documentStatus}
						isSelected={isSelected}
						displayProps={displayProps}
						allEntries={allEntries}
						typeEntryMap={typeEntryMap}
						onClickDocument={onClickDocument}
					/>
				)}
			</div>
		</>
	);
}

function DocumentTitleRow({
	entry,
	isBinary,
	isSelected,
	documentStatus,
}: {
	entry: FileEntry;
	isBinary: boolean;
	isSelected: boolean;
	documentStatus: DocumentStatus;
}) {
	return (
		<div
			className={cn(
				"truncate pr-5 text-[13px]",
				isBinary ? "text-muted-foreground" : "text-foreground",
				isSelected && !isBinary ? "font-semibold" : "font-medium",
			)}
			data-testid="document-title-row"
		>
			{hasStatusDot(documentStatus) && !isBinary && (
				<StatusDot documentStatus={documentStatus} />
			)}
			<DocumentTitleIcon
				icon={entry.icon}
				size={15}
				className="mr-1"
				testId="document-title-icon"
			/>
			{entry.title}
			{!isBinary && <StateBadge archived={entry.archived} />}
		</div>
	);
}

function DocumentDateRow({
	entry,
	allEntries,
}: {
	entry: FileEntry;
	allEntries: FileEntry[];
}) {
	const dateDisplayFormat = useDateDisplayFormat();
	const modifiedLabel = formatTimestampForDateDisplay(
		getDisplayDate(entry),
		dateDisplayFormat,
	);
	const createdLabel = entry.createdAt
		? `Created ${formatTimestampForDateDisplay(entry.createdAt, dateDisplayFormat)}`
		: null;

	if (!modifiedLabel && !createdLabel) return null;

	return (
		<div
			className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-[10px] text-muted-foreground"
			data-testid="document-date-row"
		>
			<span>{modifiedLabel}</span>
			<span className="flex min-w-0 items-center justify-end gap-1.5 text-right">
				{createdLabel && <span>{createdLabel}</span>}
				<WorkspaceBadge entry={entry} allEntries={allEntries} />
			</span>
		</div>
	);
}

function getFileKindIcon(
	fileKind: string | undefined,
): ComponentType<SVGAttributes<SVGSVGElement>> {
	if (fileKind === "text") return File;
	if (fileKind === "binary") return FileDashed;
	return FileText;
}

export function DocumentItemContent(options: {
	entry: FileEntry;
	isBinary: boolean;
	isUnavailableBinary: boolean;
	isSelected: boolean;
	documentStatus: DocumentStatus;
	changeStatus?: DocumentItemProps["changeStatus"];
	typeColor: string;
	displayProps: string[];
	allEntries: FileEntry[];
	typeEntryMap: Record<string, FileEntry>;
	onClickDocument: DocumentItemProps["onClickDocument"];
}) {
	if (options.changeStatus) {
		return (
			<ChangeDocumentContent
				entry={options.entry}
				changeStatus={options.changeStatus}
				isSelected={options.isSelected}
				isDeletedChange={options.changeStatus === "deleted"}
			/>
		);
	}

	return (
		<StandardDocumentContent
			entry={options.entry}
			isBinary={options.isBinary}
			isUnavailableBinary={options.isUnavailableBinary}
			documentStatus={options.documentStatus}
			isSelected={options.isSelected}
			typeColor={options.typeColor}
			displayProps={options.displayProps}
			allEntries={options.allEntries}
			typeEntryMap={options.typeEntryMap}
			onClickDocument={options.onClickDocument}
		/>
	);
}

function StateBadge({ archived }: { archived: boolean }) {
	if (archived) {
		return (
			<span
				className="ml-1.5 inline-block align-middle text-muted-foreground"
				style={{
					fontSize: 9,
					fontWeight: 500,
					background: "var(--muted)",
					borderRadius: 4,
					padding: "1px 4px",
					verticalAlign: "middle",
				}}
			>
				ARCHIVED
			</span>
		);
	}
	return null;
}
