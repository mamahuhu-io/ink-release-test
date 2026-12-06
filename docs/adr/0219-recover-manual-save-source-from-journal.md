---
type: ADR
id: "0219"
title: "Recover unbacked manual-save source from the save journal"
status: active
date: 2026-11-03
---

## Context

ADR-0216 requires journaling before file publication. A failed automatic-backup generation must not block manual saving when the owned snapshot and save journal remain available. Once manual save no longer requires a fresh backup, interruption between publication and binding can leave an older backup generation. Restoring that generation alone could expose older text and allow a retry to replace the just-saved latest text. Exported Markdown may also contain relative attachment paths, while the draft still needs its private owned aliases.

## Decision

**Journal the original captured draft source alongside the existing destination and native revision before publishing. On restoration under a verified native lease, prefer that original source only when its journal revision equals the current backup revision.**

The commit request accepts optional `original` source, and the save-target journal stores it atomically with the existing path/revision. File publication still journals the portable source separately, checks token/owner/revision/expected target bytes, and completes before retirement. Journal size/read/path checks remain in force; a journal write failure blocks publication. Restore does not claim that a file was saved: it restores an active draft with its stable ID and native revision. A later backup revision supersedes an older journal. Only native-resolved owned draft storage is read.

Old requests/journals without `original` remain readable and retain the existing snapshot recovery behavior. Existing ADRs are unchanged; this extends their contracts without new user-directory authority or a new command.

## Options considered

- **Original source in the atomic save-target journal** (chosen): keeps recovery independent of generating a fresh backup, preserves private resource aliases and existing publication protection.
- Require a new backup generation: recreates D6's manual-save failure.
- Ignore journal failure or restore portable Markdown as a pathless source: weakens crash recovery or loses the attachment base.

## Consequences

Manual saving can proceed when only generation writes fail. Fully unreadable/unwritable app storage still fails visibly; draft memory is retained rather than claiming a safe save. JSON overhead can reach the existing journal byte limit before plain Markdown reaches the file limit; this must fail before publication. A larger journal format or a whole-store rescue/export workflow would need a separate decision. Native and renderer regressions must cover interruption, owner isolation, stale journals, canceled/failed writes and concurrent edits. Downgrading to an older application that rejects unknown journal fields may require recovery with the newer application; source bytes are not deleted for compatibility.
