---
type: ADR
id: "0213"
title: "Keep document-list presentation and provenance free of retired knowledge workflow state"
status: accepted
date: 2026-10-29
---

## Context

ADR-0211 separated application navigation from metadata queries. The list still accepted the broader query union and constructed dormant Inbox/entity/view presentation, property-edit and archive-filter branches. Derived WorkspaceIdentity also retained mount and default-creation flags without a current responsibility. The owner approved completing these two follow-ups alongside the orphan-entry cleanup.

## Decision

Current list presentation, published AI document selection and Git workflows accept DocumentNavigationSelection only: folders and All/Changes/History. Remove entity cards, relationship-group presentation, type/view header actions, archive pills and their state/plumbing. Preserve current filtering semantics, local sorting, search, property chips, ordinary All Documents column preferences, current folder creation options, Changes previews and keyboard/multi-selection behavior.

Keep MetadataQuerySelection, collection evaluation, view/relationship parsing and source/frontmatter readers as independent read models. Their retained query tests describe file data, not enabled destinations or editable knowledge interfaces. UI retirement never rewrites user Markdown/YAML or widens operation roots.

WorkspaceIdentity describes document provenance and display only. Remove mounted and defaultForNewNotes from its type, construction, normalization and comparison, along with the index-only creationRootPath parameter chain. Actual preferredCreationRootPath handling in document creation remains independent and unchanged. Paths, labels, availability and explicit allowed/writable roots keep their current owners.

## Consequences

No previous product version or dual-format migration is supported by the retired UI/identity APIs. Existing persisted key identities and user source fields remain stable. Generic retained metadata readers do not grant permissions or create UI navigation. The obsolete typed-creation dialog, Starter downloader, property/icon edit events and other orphan entry modules are removed separately in the same task batch.

Verification must cover ordinary document creation, source metadata preservation, current list sorting/search/multi-selection and Changes, provenance updates without redundant scans, AI-disabled context, root scope and shared query readers. Browser mocks do not establish native acceptance; normal local gates and native QA remain distinct evidence.

This decision extends [ADR-0211](0211-navigation-and-metadata-query-boundaries.md); it does not rewrite historical ADRs or introduce a dependency, storage migration or platform.
