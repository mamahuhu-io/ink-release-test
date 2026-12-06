import {
	audioParse,
	createCodeBlockSpec,
	BlockNoteSchema,
	createAudioBlockConfig,
	createStyleSpec,
	createVideoBlockConfig,
	defaultInlineContentSpecs,
	videoParse,
} from "@blocknote/core";
import {
	AudioToExternalHTML,
	createReactBlockSpec,
	createReactInlineContentSpec,
	VideoToExternalHTML,
} from "@blocknote/react";
import { lazy, Suspense } from "react";
import { resolveWikilinkColor as resolveColor } from "../utils/wikilinkColors";
import { resolveEntry } from "../utils/wikilink";
import { MATH_BLOCK_TYPE, MATH_INLINE_TYPE } from "../utils/mathMarkdown";
import {
	MERMAID_BLOCK_TYPE,
	mermaidFenceSource,
} from "../utils/mermaidMarkdown";
import {
	TLDRAW_BLOCK_TYPE,
	TLDRAW_DEFAULT_HEIGHT,
} from "../utils/tldrawMarkdown";
import {
	HTML_BLOCK_DEFAULT_HEIGHT,
	HTML_BLOCK_TYPE,
} from "../utils/htmlBlockMarkdown";
import { MARKDOWN_HIGHLIGHT_STYLE } from "../utils/markdownHighlightMarkdown";
import { createInkCodeBlockOptions } from "./codeBlockOptions";
import { HtmlBlock } from "./HtmlBlock";
import { DocumentTitleIcon } from "./DocumentTitleIcon";
import { MermaidDiagram } from "./MermaidDiagram";
import { updateTldrawBlockPropsSafely } from "./tldrawBlockProps";
import { CalloutBlockSpec } from "./CalloutBlock";
import {
	MathRender,
	MathBlockEditor,
	InkAudioBlock,
	InkVideoBlock,
} from "./editorSchema";
import { _wikilinkEntriesRef } from "../utils/wikilink";
const TldrawWhiteboard = lazy(() =>
	import("./TldrawWhiteboard").then((module) => ({
		default: module.TldrawWhiteboard,
	})),
);

function resolveWikilinkColor(target: string) {
	return resolveColor(_wikilinkEntriesRef.current, target);
}

/** Resolve the display text and optional note icon for a wikilink target.
 *  Priority: pipe display text → entry title → humanised path stem */
function resolveDisplayInfo(target: string): {
	text: string;
	icon: string | null;
} {
	const pipeIdx = target.indexOf("|");
	if (pipeIdx !== -1) return pipedDisplayInfo(target, pipeIdx);
	const entry = resolveEntry(_wikilinkEntriesRef.current, target);
	if (entry) return { text: entry.title, icon: entry.icon ?? null };
	const last = target.split("/").pop() ?? target;
	return {
		text: last.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
		icon: null,
	};
}

function pipedDisplayInfo(
	target: string,
	pipeIndex: number,
): { text: string; icon: string | null } {
	const entry = resolveEntry(
		_wikilinkEntriesRef.current,
		target.slice(0, pipeIndex),
	);
	return { text: target.slice(pipeIndex + 1), icon: entry?.icon ?? null };
}

const WikiLink = createReactInlineContentSpec(
	{
		type: "wikilink" as const,
		propSchema: {
			target: { default: "" },
		},
		content: "none",
	},
	{
		render: (props) => {
			const target = props.inlineContent.props.target;
			const { color, isBroken } = resolveWikilinkColor(target);
			const { text, icon } = resolveDisplayInfo(target);
			return (
				<span
					className={`wikilink${isBroken ? " wikilink--broken" : ""}`}
					data-target={target}
					style={{ color }}
				>
					<DocumentTitleIcon icon={icon} size={14} className="mr-1 align-middle" />
					{text}
				</span>
			);
		},
	},
);

const MathInline = createReactInlineContentSpec(
	{
		type: MATH_INLINE_TYPE,
		propSchema: {
			latex: { default: "" },
		},
		content: "none",
	},
	{
		render: (props) => (
			<MathRender latex={props.inlineContent.props.latex} displayMode={false} />
		),
	},
);

const MathBlock = createReactBlockSpec(
	{
		type: MATH_BLOCK_TYPE,
		propSchema: {
			latex: { default: "" },
		},
		content: "none",
	},
	{
		render: (props) => (
			<MathBlockEditor block={props.block} editor={props.editor} />
		),
	},
);

function readCodeElementLanguage(code: Element): string | null {
	const language =
		code.getAttribute("data-language") ??
		Array.from(code.classList)
			.find((className) => className.startsWith("language-"))
			?.replace(/^language-/u, "");
	if (!language) return null;

	return language.trim().split(/\s+/u)[0]?.toLowerCase() ?? null;
}

function readMermaidPreElement(
	element: HTMLElement,
): { source: string; diagram: string } | undefined {
	if (element.tagName !== "PRE") return undefined;
	if (
		element.childElementCount !== 1 ||
		element.firstElementChild?.tagName !== "CODE"
	)
		return undefined;

	const code = element.firstElementChild;
	if (readCodeElementLanguage(code) !== "mermaid") return undefined;

	const diagram = code.textContent?.endsWith("\n")
		? code.textContent
		: `${code.textContent ?? ""}\n`;
	return {
		diagram,
		source: mermaidFenceSource({ diagram }),
	};
}

function readHtmlPreElement(
	element: HTMLElement,
): { height: string; html: string } | undefined {
	if (element.tagName !== "PRE") return undefined;
	if (
		element.childElementCount !== 1 ||
		element.firstElementChild?.tagName !== "CODE"
	)
		return undefined;

	const code = element.firstElementChild;
	if (readCodeElementLanguage(code) !== "html") return undefined;

	const html = code.textContent?.endsWith("\n")
		? code.textContent
		: `${code.textContent ?? ""}\n`;
	return {
		height: HTML_BLOCK_DEFAULT_HEIGHT,
		html,
	};
}

const MermaidBlock = createReactBlockSpec(
	{
		type: MERMAID_BLOCK_TYPE,
		propSchema: {
			source: { default: "" },
			diagram: { default: "" },
		},
		content: "none",
	},
	{
		runsBefore: ["codeBlock"],
		parse: readMermaidPreElement,
		render: (props) => (
			<MermaidDiagram
				diagram={props.block.props.diagram}
				source={props.block.props.source}
			/>
		),
	},
);

const AudioBlockSpec = createReactBlockSpec(
	createAudioBlockConfig,
	(config) => ({
		render: InkAudioBlock,
		parse: audioParse(config),
		toExternalHTML: AudioToExternalHTML,
		runsBefore: ["file"],
	}),
);

const VideoBlockSpec = createReactBlockSpec(
	createVideoBlockConfig,
	(config) => ({
		render: InkVideoBlock,
		parse: videoParse(config),
		toExternalHTML: VideoToExternalHTML,
		runsBefore: ["file"],
	}),
);

const TldrawBlock = createReactBlockSpec(
	{
		type: TLDRAW_BLOCK_TYPE,
		propSchema: {
			boardId: { default: "" },
			height: { default: TLDRAW_DEFAULT_HEIGHT },
			snapshot: { default: "{}" },
			width: { default: "" },
		},
		content: "none",
	},
	{
		runsBefore: ["codeBlock"],
		meta: { selectable: false },
		render: (props) => (
			<Suspense
				fallback={
					<div className="tldraw-whiteboard tldraw-whiteboard--loading" />
				}
			>
				<TldrawWhiteboard
					boardId={props.block.props.boardId}
					height={props.block.props.height}
					snapshot={props.block.props.snapshot}
					width={props.block.props.width}
					onSnapshotChange={(snapshot) => {
						updateTldrawBlockPropsSafely({
							blockId: props.block.id,
							editor: props.editor,
							nextProps: (currentProps) => ({
								...currentProps,
								snapshot,
							}),
						});
					}}
					onSizeChange={(size) => {
						updateTldrawBlockPropsSafely({
							blockId: props.block.id,
							editor: props.editor,
							nextProps: (currentProps) => ({
								...currentProps,
								height: size.height,
								width: size.width,
							}),
						});
					}}
				/>
			</Suspense>
		),
	},
);

const HtmlBlockSpec = createReactBlockSpec(
	{
		type: HTML_BLOCK_TYPE,
		propSchema: {
			height: { default: "320" },
			html: { default: "" },
			scripts: { default: "blocked" },
		},
		content: "none",
	},
	{
		runsBefore: ["codeBlock"],
		meta: { selectable: false },
		parse: readHtmlPreElement,
		render: (props) => <HtmlBlock block={props.block} editor={props.editor} />,
	},
);

const codeBlock = createCodeBlockSpec(createInkCodeBlockOptions());

const audioBlock = AudioBlockSpec();

const htmlBlock = HtmlBlockSpec();

const mathBlock = MathBlock();

const mermaidBlock = MermaidBlock();

const tldrawBlock = TldrawBlock();

const videoBlock = VideoBlockSpec();

const calloutBlock = CalloutBlockSpec();

function markdownHighlightElement(): {
	dom: HTMLElement;
	contentDOM: HTMLElement;
} {
	const mark = document.createElement("mark");
	mark.className = "markdown-highlight";
	return { dom: mark, contentDOM: mark };
}

const MarkdownHighlightStyle = createStyleSpec(
	{
		type: MARKDOWN_HIGHLIGHT_STYLE,
		propSchema: "boolean",
	},
	{
		render: markdownHighlightElement,
		toExternalHTML: markdownHighlightElement,
		parse: (element) => (element.tagName === "MARK" ? true : undefined),
	},
);

export const schema = BlockNoteSchema.create({
	inlineContentSpecs: {
		...defaultInlineContentSpecs,
		wikilink: WikiLink,
		mathInline: MathInline,
	},
}).extend({
	styleSpecs: {
		[MARKDOWN_HIGHLIGHT_STYLE]: MarkdownHighlightStyle,
	},
	blockSpecs: {
		audio: audioBlock,
		calloutBlock,
		htmlBlock,
		mathBlock,
		mermaidBlock,
		tldrawBlock,
		codeBlock,
		video: videoBlock,
	},
});
