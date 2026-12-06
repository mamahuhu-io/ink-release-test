import { describe, expect, it, vi } from 'vitest'
import {
  isTauriAssetUrl,
  isAttachmentUrl,
  portableAttachmentPathFromAnyAssetUrl,
  portableAttachmentPathFromDocumentRootAssetUrl,
  portableAttachmentPathFromDocumentRootPath,
  resolveAttachmentPath,
  attachmentAssetUrlInDocumentRoot,
} from './attachmentPaths'

vi.mock('@tauri-apps/api/core', () => ({
  convertFileSrc: vi.fn((path: string) => `asset://localhost/${encodeURIComponent(path)}`),
}))

function assetUrl(path: string): string {
  return `asset://localhost/${encodeURIComponent(path)}`
}

describe('resolveAttachmentPath', () => {
  it('resolves relative attachment URLs inside the active document root', () => {
    expect(resolveAttachmentPath({ url: 'attachments/report.pdf', documentRootPath: '/vault' })).toBe(
      '/vault/attachments/report.pdf',
    )
    expect(resolveAttachmentPath({ url: './attachments/report.pdf', documentRootPath: '/vault' })).toBe(
      '/vault/attachments/report.pdf',
    )
    expect(resolveAttachmentPath({ url: '/attachments/report.pdf', documentRootPath: '/vault' })).toBe(
      '/vault/attachments/report.pdf',
    )
  })

  it('resolves encoded Tauri asset URLs inside the active document root', () => {
    expect(
      resolveAttachmentPath({
        url: 'asset://localhost/%2Fvault%2Fattachments%2Freport.pdf',
        documentRootPath: '/vault',
      }),
    ).toBe('/vault/attachments/report.pdf')
  })

  it('rejects asset URLs outside the active document root', () => {
    expect(
      resolveAttachmentPath({
        url: 'asset://localhost/%2Fother%2Fattachments%2Freport.pdf',
        documentRootPath: '/vault',
      }),
    ).toBeNull()
  })

  it('rejects unsafe relative attachment traversal', () => {
    expect(
      resolveAttachmentPath({
        url: 'attachments/../secret.pdf',
        documentRootPath: '/vault',
      }),
    ).toBeNull()
  })

  it('keeps Windows document root paths case-insensitive and separator-safe', () => {
    expect(
      resolveAttachmentPath({
        url: 'asset://localhost/C%3A%5CVault%5Cattachments%5CReport.pdf',
        documentRootPath: 'c:\\vault',
      }),
    ).toBe('C:\\Vault\\attachments\\Report.pdf')
  })

  it('identifies attachment URLs before falling back to external link handling', () => {
    expect(isAttachmentUrl({ url: 'attachments/report.pdf' })).toBe(true)
    expect(isAttachmentUrl({ url: './attachments/report.pdf' })).toBe(true)
    expect(isAttachmentUrl({ url: '/attachments/report.pdf' })).toBe(true)
    expect(
      isAttachmentUrl({
        url: 'asset://localhost/%2Fvault%2Fattachments%2Freport.pdf',
      }),
    ).toBe(true)
    expect(isAttachmentUrl({ url: 'https://example.com/report.pdf' })).toBe(false)
  })
})

describe('document root attachment URL/path conversions', () => {
  it('builds asset URLs from portable attachment paths', () => {
    expect(
      attachmentAssetUrlInDocumentRoot({
        attachmentPath: 'attachments/shot.png',
        documentRootPath: '/vault',
      }),
    ).toBe(assetUrl('/vault/attachments/shot.png'))
  })

  it('converts current-document root asset URLs back to portable attachment paths', () => {
    expect(
      portableAttachmentPathFromDocumentRootAssetUrl({
        url: assetUrl('/vault/attachments/shot.png'),
        documentRootPath: '/vault',
      }),
    ).toBe('attachments/shot.png')
  })

  it('converts current-document root attachment paths back to portable attachment paths', () => {
    expect(
      portableAttachmentPathFromDocumentRootPath({
        path: '/vault/attachments/report.pdf',
        documentRootPath: '/vault',
      }),
    ).toBe('attachments/report.pdf')
  })

  it('keeps Windows attachment path normalization case-insensitive', () => {
    expect(
      portableAttachmentPathFromDocumentRootPath({
        path: 'C:\\Vault\\attachments\\Report.pdf',
        documentRootPath: 'c:\\vault',
      }),
    ).toBe('attachments/Report.pdf')
  })

  it('rejects non-attachment paths inside the current document root', () => {
    expect(
      portableAttachmentPathFromDocumentRootPath({
        path: '/vault/notes/report.pdf',
        documentRootPath: '/vault',
      }),
    ).toBeNull()
  })

  it('extracts portable attachment paths from legacy asset URLs in another document root', () => {
    expect(
      portableAttachmentPathFromAnyAssetUrl({
        url: assetUrl('/old-vault/attachments/shot.png'),
      }),
    ).toBe('attachments/shot.png')
  })

  it('identifies every Tauri asset URL form used by editor media flows', () => {
    expect(isTauriAssetUrl({ url: 'asset://localhost/%2Fvault%2Fattachments%2Fshot.png' })).toBe(true)
    expect(isTauriAssetUrl({ url: 'http://asset.localhost/%2Fvault%2Fattachments%2Fshot.png' })).toBe(true)
    expect(isTauriAssetUrl({ url: 'asset:///vault/attachments/shot.png' })).toBe(true)
    expect(isTauriAssetUrl({ url: 'https://example.com/shot.png' })).toBe(false)
  })
})
