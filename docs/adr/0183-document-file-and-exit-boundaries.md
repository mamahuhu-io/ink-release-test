# ADR-0183: Document file selection and native exit boundaries

Date: 2026-09-21
Status: accepted for the local document-editor migration

## Context

ADR-0182 retains the existing save coordinator and Git/AI integrations. A document
picker, folder changes and application exit must not discard pending editor
buffers. The upstream updater must not install a different product over this fork.

## Decision

- Native Open File and Save As use the existing dialog plugin. A file inside the
  current folder retains its scope and other tabs. A file outside it selects its
  parent as the next folder, after saving current documents. Git and AI stay scoped
  to that folder; mounted knowledge workspaces are disabled in this edition.
- Save As flushes pending edits, reads the complete saved source, and writes the
  chosen destination through the existing validated file command. Folder
  registration precedes cross-folder writes. The picker owns overwrite consent.
- Opening an explicitly selected file takes precedence over a stored tab session.
  Session storage retains paths only; this is not an unsaved-draft crash backup.
- Native window close waits for the save coordinator. Application quit requests
  acknowledgements from every main/note window. Any save failure cancels exit.
- Clean background tabs reload from disk on activation. Dirty buffers remain
  authoritative until explicitly saved or discarded. Removing one document must
  not clear other tabs, including deletion, folder deletion and Git refresh paths.
- `documentEdition.json` disables upstream updating; backend check/download
  commands enforce the policy before network or installation work. No updater
  artifacts or endpoint are configured for this local edition.

## Consequences

The first iteration keeps one active folder scope rather than combining unrelated
folders into a knowledge workspace. Existing internal vault types remain adapters.
Application identifiers and installer/release branding still need an explicit
product decision before distribution. Forced termination cannot await a save;
recovering unsaved drafts after a crash is a separate future storage decision.
