import { invoke } from '@tauri-apps/api/core'
import { legacyDraftResourceLinks, rewriteLegacyDraftResources } from './legacyDraftResourceLinks'
import { isTauri } from '../mock-tauri/index'
import { draftImageUrls, rewriteDraftAssets, type DraftAssetLink } from './draftAssetLinks'

/** Recovery copies own their portable assets before the original journal is acknowledged. */
export async function prepareRecoveredDraftSource(original: string, destination: string, content: string): Promise<string> {
  const privateUrls = draftImageUrls(content).filter(url => url.startsWith('asset://') || url.startsWith('http://asset.localhost/'))
  const urls = [...new Set([...privateUrls, ...legacyDraftResourceLinks(content).map(link => link.url)])]
  if (!isTauri() || !urls.length) return content
  const links = await invoke<DraftAssetLink[]>('recover_document_draft_assets', { original, destination, urls })
  return rewriteLegacyDraftResources(rewriteDraftAssets(content, links), links)
}
