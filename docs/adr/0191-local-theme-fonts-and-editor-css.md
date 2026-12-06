---
type: ADR
id: "0191"
title: "Local theme packages with managed fonts and scoped editor CSS"
status: active
date: 2026-09-24
supersedes: "0190"
---

## Context

The owner requests locally bundled fonts and editor styling beyond JSON tokens,
without Typora compatibility. Existing v1 themes and document editing must remain
stable. Themes are installation preferences, not vault or Markdown content.

## Decision

Retain v1 JSON support and add v2 theme directories containing theme.json, declared
stylesheets, and local font resources. Use PostCSS 8.5.25 as a direct dependency
(already present transitively) to parse CSS rules and report source locations.
Allow only the documented public selector vocabulary and presentation properties.
Compile public selectors to an internal editor adapter rather than persisting
classes into documents. Reject at-rules, nested rules, arbitrary selectors,
!important, URLs, and external assets. Emit screen-only rules outside the PDF
export root. Color-only custom variables use the --theme- prefix.

Load declared WOFF/WOFF2/TTF/OTF bytes through FontFace, with names isolated by
theme identity. Prepare both CSS variants and all fonts before activation. Retain
the previous active theme when preparation fails. Mode changes reuse prepared
resources; replacing/resetting a theme releases previously registered faces.

Native storage copies validated, declared resources into a staging directory and
publishes the installed directory under the theme ID. Explicit replacements keep
the previous directory in .<id>.backup; discovery recovers that backup when a
crash left the current directory absent. Relative resource paths reject traversal,
absolute paths and symlinks. Limits: manifest/CSS 128 KiB each, font 30 MiB, package
100 MiB, up to 32 font faces. A process mutex serializes package writes and reads.
Browser fixtures store font/CSS package bytes in IndexedDB, with a small manifest
index and selection in the existing localStorage library. Browser replacement
retains a backup and restores prior package data if updating the manifest fails.

## Consequences

The public CSS vocabulary is a versioned contract independent of BlockNote DOM.
No new markup is serialized, editors are not remounted, and source-mode font
settings have their own variables. UI controls remain outside the selector API.
Native WebView and production CSP need direct QA because a browser mock does not
prove native resource loading. v1 themes cannot be overwritten by v2 imports.

Font subsets fall back for missing glyphs. ZIP import, remote resources, variable
font axes, unicode-range descriptors, filesystem watching, custom print styles,
arbitrary app CSS, and Typora selectors remain unsupported. Rich-code syntax
highlighting retains the existing GitHub palettes; theme CSS can style its shell
and typography. Mermaid/whiteboard internals remain owned by their renderers.
