import { portableAttachmentPathFromDocumentRootAssetUrl } from '../utils/attachmentPaths'
import { documentDirectory } from '../utils/documentDirectory'
import type { FileEntry } from '../types'
import { rewriteDraftAssets, mapDraftResourceUrls, type DraftAssetLink } from './draftAssetLinks'
import { acknowledgeDraftBackup, editOpenDocument, restoreDraftDocument, bindDraftToFile, type OpenDocument, type StoredDraftSnapshot } from '../models/openDocument'

export type WriteDraft = (expected: number, source: StoredDraftSnapshot['source']) => Promise<StoredDraftSnapshot>

/** Local edit revisions and native commit revisions deliberately have separate counters. */
export class DraftBuffer {
  document: OpenDocument
  private links: DraftAssetLink[] = []
  private backingRevision: number
  private inFlight: Promise<void> | null = null

  constructor(snapshot: StoredDraftSnapshot) {
    this.document = restoreDraftDocument(snapshot)
    this.backingRevision = snapshot.revision
  }

  get nativeRevision(): number { return this.backingRevision }
  get pending(): boolean { return this.document.revision !== (this.document.kind === 'draft' ? this.document.backedUpRevision : this.document.persistedRevision) }
  edit(content: string): void {
    const rewritten = rewriteDraftAssets(content, this.links)
    const portable = this.document.kind === 'file' ? mapDraftResourceUrls(rewritten, url => portableAttachmentPathFromDocumentRootAssetUrl({ url, documentRootPath: documentDirectory(this.document.kind === 'file' ? this.document.entry.path : '') })) : rewritten
    this.document = editOpenDocument(this.document, portable)
  }
  addLinks(links: DraftAssetLink[]): void {
    this.links = [...new Map([...this.links, ...links].map(link => [link.from, link])).values()]
    this.document = { ...this.document, content: rewriteDraftAssets(this.document.content, this.links) }
  }
  bind(entry: FileEntry, revision: number, backingRevision: number, links: DraftAssetLink[]): void {
    if (this.document.kind !== 'draft') throw new Error('DOCUMENT_ALREADY_BOUND')
    this.addLinks(links)
    if (this.document.kind !== 'draft') return
    this.document = bindDraftToFile(this.document, entry, revision)
    this.backingRevision = backingRevision
  }

  async settle(): Promise<void> { while (this.inFlight) await this.inFlight }

  flush(write: WriteDraft): Promise<void> {
    if (this.inFlight) return this.inFlight
    if (!this.pending) return Promise.resolve()
    this.inFlight = this.saveSnapshot(write).finally(() => { this.inFlight = null })
    return this.inFlight
  }

  private async saveSnapshot(write: WriteDraft): Promise<void> {
    const captured = this.document
    const snapshot = await write(this.backingRevision, {
      content: captured.content, suggestedName: captured.kind === 'draft' ? captured.suggestedName ?? null : null,
      suggestedDirectory: captured.kind === 'draft' ? captured.suggestedDirectory ?? null : null,
    })
    this.backingRevision = snapshot.revision
    this.document = this.document.kind === 'draft'
      ? acknowledgeDraftBackup(this.document, captured.revision)
      : { ...this.document, persistedRevision: captured.revision }
  }
}
