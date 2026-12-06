import type { KeyboardEventHandler, PointerEventHandler, Ref } from "react";
interface MockWorkbookProps {
	onFocus: Ref<HTMLDivElement>;
	onKeyDown: KeyboardEventHandler<HTMLDivElement>;
	onPointerDown: PointerEventHandler<HTMLDivElement>;
}

export function MockWorkbook({
	onFocus,
	onKeyDown,
	onPointerDown,
}: MockWorkbookProps) {
	return (
		<div className="scroll" data-testid="mock-sheet-scroll">
			<div
				role="listbox"
				aria-label="Spreadsheet workbook"
				tabIndex={0}
				className="sheet-container"
				data-testid="ironcalc-workbook"
				ref={onFocus}
				onKeyDown={onKeyDown}
				onPointerDown={onPointerDown}
			>
				<MockWorkbookCanvas />
			</div>
		</div>
	);
}

function MockWorkbookCanvas() {
	return (
		<>
			<canvas data-testid="mock-sheet-canvas" />
			<input
				aria-label="Formula"
				data-testid="mock-formula-input"
				style={{ caretColor: "rgb(242, 153, 74)" }}
			/>
			<div
				data-testid="mock-selection-outline"
				style={{
					background: "none",
					border: "2px solid rgb(242, 153, 74)",
					height: "20px",
					lineHeight: "18px",
					width: "100px",
				}}
			/>
			<MockWorkbookDecorations />
		</>
	);
}

function MockWorkbookDecorations() {
	return (
		<>
			<div
				data-testid="mock-range-outline"
				style={{
					backgroundColor: "rgba(242, 153, 74, 0.1)",
					border: "1px solid rgb(242, 153, 74)",
					borderRadius: "3px",
					height: "60px",
					position: "absolute",
					width: "100px",
				}}
			/>
			<div
				data-testid="mock-selection-handle"
				style={{
					backgroundColor: "rgb(242, 153, 74)",
					cursor: "crosshair",
					height: "5px",
					position: "absolute",
					width: "5px",
				}}
			/>
			<div
				data-testid="mock-editing-outline"
				style={{
					border: "2px solid rgb(242, 153, 74)",
					height: "20px",
					left: "10px",
					position: "absolute",
					top: "20px",
					width: "100px",
				}}
			>
				<div>
					<textarea aria-label="Cell editor" />
				</div>
			</div>
		</>
	);
}
