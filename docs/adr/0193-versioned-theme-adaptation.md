---
type: ADR
id: "0193"
title: "Versioned presentation adapters and bounded diagram theme rendering"
status: proposed
supersedes: "0191"
---

## Context

The owner authorizes Ink presentation adapters to support an independent Typora converter without adding conversion work to editing. The existing v2 storage format and v1/v2 themes must remain valid. The owner has approved local implementation under a 72-hour analyzer exception; this ADR remains proposed until release gates pass.

## Decision

Retain schemaVersion 2 and add an explicit contractVersion 1 marker for new packages. Older Ink rejects that unknown field rather than silently dropping mode typography. Native storage remains unchanged. The machine-readable themeContract.json defines public presentation selectors and properties; the converter ships an exact tested snapshot. Ink does not load or convert Typora CSS.

Permit variant typography, validated with the same reference types and bounds as common typography. Common values remain fallbacks; appearance values use root aliases consumed by the existing editor variables without remounting or rewriting documents. Fonts in both mode maps use managed package family names.

Expose callout containers, titles, bodies, an enumerated data-type adapter, default highlights, checked boxes, completed task text, and separate list marker roles. Highlight declarations compile to local custom properties, preserving explicit user highlight colors. Keep selector/property allowlists, size limits, CSP and screen-only editor scoping. Do not accept arbitrary attributes, at-rules, layout controls or Typora DOM selectors.

Publish a small effective Mermaid palette only when its values change. Existing rendering is serialized with configuration changes. A shared IntersectionObserver defers offscreen diagram work; queued obsolete requests are skipped. SVG cache keys include the instance identity, palette and source; at most 24 entries and 4 MiB of key/SVG UTF-8 bytes are retained. Old SVG may remain until replacement is ready. No shared cached SVG is transplanted across instance IDs. Cache is ephemeral; no source content telemetry is emitted.

## Consequences

Prompt/callout and highlight styling uses CSS rather than per-block subscriptions. Only diagram components subscribe to diagram palette changes. App theme import/selection events already measure adoption; no per-render analytics are added. Theme-native interfaces remain useful without Typora. Rich-code palettes, renderer-internal selectors, collapsible callouts and print theme parity remain outside this decision. Visual and performance checks remain release conditions.
