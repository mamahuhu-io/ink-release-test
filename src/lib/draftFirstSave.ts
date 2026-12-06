import type { DraftBuffer } from './draftBuffer'
import { draftBackend } from './draftBackend'
import { draftImageUrls, rewriteDraftAssets } from './draftAssetLinks'
import type { DraftDocument } from '../models/openDocument'
import type { FileEntry } from '../types'

export async function firstSaveDraft(options: {
  buffer: DraftBuffer; capture: () => void; report: (error: unknown) => void;
  pick: (document: DraftDocument, hint: string | null) => Promise<string | null>;
  confirm: (path: string) => Promise<boolean>;
}): Promise<FileEntry | null> {
  const { buffer } = options
  if (buffer.document.kind !== 'draft') return null
  const id = buffer.document.id
  options.capture()
  const hint = await draftBackend.hint(id)
  if (buffer.document.kind !== 'draft') return null
  const path = await options.pick(buffer.document, hint)
  if (!path) return null
  const plan = await draftBackend.prepare(id, path)
  if (plan.replace && !await options.confirm(plan.path)) return null
  // A running backup may advance the native revision. Its failure must not block
  // manual publication: native commit journals the captured source before writing.
  try { await buffer.settle() } catch (error) { options.report(error) }
  options.capture()
  await adoptInlineImages(buffer)
  options.capture()
  const captured = buffer.document
  const revision = buffer.nativeRevision
  const links = await draftBackend.export(id, draftImageUrls(captured.content))
  const content = rewriteDraftAssets(captured.content, links)
  await draftBackend.commit(id, plan, revision, content, captured.content)
  const entry = await draftBackend.finish(id, plan, revision)
  buffer.bind(entry, captured.revision, revision, links)
  return entry
}
async function adoptInlineImages(buffer: DraftBuffer): Promise<void> {
  try {
    for (const url of draftImageUrls(buffer.document.content)) {
      if (!/^data:(image\/(?:png|jpeg|gif|webp|svg\+xml|bmp|x-ms-bmp|tiff)|application\/pdf);base64,/u.test(url)) continue
      const asset = await draftBackend.stage(buffer.document.id, url)
      if (asset !== url) buffer.addLinks([{ from: url, to: asset }])
    }
  } catch (error) {
    throw new Error('DRAFT_ATTACHMENT_STAGE_FAILED', { cause: error })
  }
}
