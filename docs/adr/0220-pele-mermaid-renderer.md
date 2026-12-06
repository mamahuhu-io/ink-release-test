---
type: ADR
id: "0220"
title: "Render Mermaid diagrams with Pele"
status: active
date: 2026-11-07
---

## Context

Supersedes [ADR-0088](0088-markdown-durable-mermaid-diagrams.md).

Ink stores diagrams as fenced `mermaid` Markdown and renders them in the rich editor. The storage and placeholder round-trip from ADR-0088 remain correct, but the rendering dependency has costs: Mermaid 11 ships a large renderer, mutates the host document while laying out diagrams, and requires nonce-stamped `<style>` injection to theme SVG output safely.

Pele 1.13.0 is an Obsidian-maintained Mermaid-to-SVG renderer with no runtime dependencies, synchronous and lazy asynchronous entry points, per-diagram-type chunks, typed render errors, and CSS-variable theming. Ink's fixture set was verified against Pele before adoption: all supported diagram types (flowchart, sequence, gantt, timeline, subgraphs) render, invalid sources reject with `PeleError`, and `classDef` styling is preserved.

Pele targets Mermaid 12.1.0 syntax. Its option model differs from Mermaid: `themeVariables` from `%%{init: ...}%%` are ignored, and per-type timeline source must encode colons inside period labels as a named entity.

## Decision

**Ink renders `mermaid` fenced blocks through Pele's lazy `renderAsync` behind a small `renderDiagram` adapter, while keeping the existing `mermaidBlock` schema, Markdown codec, raw editor, fallback, and sanitizer contracts unchanged.**

The implementation:

- `src/components/diagrams/renderDiagram.ts` is the only module that imports Pele. It normalizes source, forwards `idPrefix`, measured `maxWidth`, fonts, `responsive`, and disables links/images.
- `MermaidDiagram` measures its figure width in buckets, renders only when visible, and serializes renders through the existing queue.
- Diagram theming moves from Mermaid `themeVariables` to `--pele-*` CSS variables published by the theme runtime. `classDef` and `style` directives inside a note still win locally.
- `normalizeMermaidSourceForRender` rewrites colons inside timeline period labels to `&colon;`, because Pele's timeline grammar rejects literal `HH:MM` period labels. The stored Markdown is never rewritten.
- Pele SVG passes through the existing DOMPurify `SafeSvgDiv` pipeline. Pele emits no `<style>` elements or `foreignObject`, so the runtime nonce path remains only for other SVG sources.
- The `mermaid` dependency is removed; Pele becomes the sole diagram renderer.

## Options considered

- **Pele behind an adapter** (chosen): smaller dependency surface, per-type lazy chunks, typed errors, and no host-document mutation, at the cost of a theme-option and timeline-source compatibility layer.
- **Keep Mermaid 11**: no migration work and full `themeVariables` support, but retains the larger bundle, host DOM mutation, and nonce-based style injection.
- **Keep both renderers with a runtime toggle**: allows per-note fallback, but doubles render and test surface and leaves two theming models to maintain.
- **Render server-side or precompute SVG on save**: removes runtime rendering cost, but breaks live editing, local-only files, and source fidelity.

## Consequences

- Diagram storage, raw-mode round-trips, invalid-source fallback, and sanitization behavior are unchanged.
- Notes that rely on `%%{init: themeVariables}%%` for colors lose those colors; Ink theme variables and `classDef`/`style` directives are the supported theming paths.
- Timeline period labels containing colons render correctly, but the normalized source differs from what Pele receives; future Pele releases that accept literal colons should remove the workaround.
- Smoke tests and consumers must use Pele class names (`.pele-node`, `.pele-edge`, `.pele-marker`, `.pele-label`, `.pele-task`, `.pele-event`) instead of Mermaid's (`.node`, `.flowchart-link`, `marker path`, `.nodeLabel`, `.task`, `.timeline-node`).
- Pele's public API and per-type coverage are now the upgrade gate. Upgrade it deliberately with the fixture compatibility test and diagram smoke suite.
- Re-evaluate if Pele stops tracking current Mermaid syntax, loses a diagram type Ink supports, or its output cannot be rendered safely in the editor and PDF export.
