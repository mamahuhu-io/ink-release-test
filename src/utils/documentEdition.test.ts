import { describe, expect, it } from 'vitest'
import edition from '../shared/documentEdition.json'
import configuration from '../../src-tauri/tauri.conf.json'

describe('local document edition distribution', () => {
  it('does not authorize upstream update checks or produce upstream updater artifacts', () => {
    expect(edition.updatesEnabled).toBe(false)
    expect(configuration.bundle.createUpdaterArtifacts).toBe(false)
    expect(configuration.plugins.updater.endpoints).toEqual([])
  })
})
