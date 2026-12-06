import { afterEach, describe, expect, it } from 'vitest'
import { labelFromPath } from './folderLabels'

afterEach(() => { document.documentElement.lang = 'en' })

describe('folder labels', () => {
  it.each([
    ['/docs/work', 'work'],
    ['/docs/work///', 'work'],
    ['C:\\Documents\\Project\\', 'Project'],
  ])('uses the final path segment for %s', (path, label) => {
    expect(labelFromPath(path)).toBe(label)
  })

  it('uses the explicit locale for a path without a name', () => {
    expect(labelFromPath('/', 'zh-CN')).toBe('文件夹')
  })

  it('uses the interface locale when no locale was supplied', () => {
    document.documentElement.lang = 'zh-CN'
    expect(labelFromPath('/')).toBe('文件夹')
  })
})
