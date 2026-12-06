---
type: ADR
id: "0187"
title: "Unified document tree navigation"
status: active
date: 2026-09-23
---

## Context

The document edition's sidebar separated folders from a flat file list. Selecting a folder filtered its direct files into a different scroll region; parents with only nested documents appeared empty. The document edition needs to expose filesystem location while allowing users to browse several folders at once.

## Decision

Render folders and files as a single virtualized list of visible tree nodes. This supersedes the separate folder/file browsing presentation in ADR-0033 and the direct-root-list interaction described in ADR-0100, while retaining its synthetic, immutable root node. Backend folder and entry APIs remain unchanged.

- Combine filesystem folders (including empty directories) with indexed file ancestors, scoped to the selected root. Indexed files remain reachable even if the older folder API omits their ancestors.
- Expand the root initially; keep ordinary directories collapsed until explicitly opened or needed to reveal the active document.
- A folder's disclosure button and double-click control expansion. Single-click selects its creation/action destination without filtering out other visible nodes. Rename is a context-menu action.
- Flatten only expanded directories, sort sibling folders before sibling files, and reuse Virtuoso to bound mounted rows. Arrow keys, Home and End navigate the virtualized tree.
- Search switches to filename matches with relative paths. Clearing search restores expansion state; opening another document reveals its ancestors and scrolls to it without focusing away from the editor.
- Reuse existing folder context menus, rename input, note rename dialog, drag/drop mutation boundary, translations and shadcn controls. Folder creation uses a dialog with an explicit mouse-accessible submit button.

## Consequences

The document sidebar has one scrolling surface. Root-title navigation clears filename search and expands the root, without a second flat-all-files mode. Folder selection remains available for creation and other application commands. The legacy knowledge sidebar retains its existing FolderTree component. No storage migration or dependency is needed.

`document_navigation_opened` records sidebar tree/search adoption with source and relative depth only; names, paths, query text and content are not captured. Tree disclosure is local to the mounted root; switching roots resets it.
