import { describe, expect, it } from 'vitest'
import { captureMenuTextTarget, restoreMenuTextTarget } from './menuTextTarget'
describe('desktop menu text target', () => {
  it('restores an input selection after menu focus', () => {
    const input = document.createElement('input')
    input.value = 'hello world'
    const trigger = document.createElement('button')
    document.body.append(input, trigger)
    input.focus(); input.setSelectionRange(1, 4)
    captureMenuTextTarget()
    trigger.focus()
    restoreMenuTextTarget()
    expect(document.activeElement).toBe(input)
    expect(input.selectionStart).toBe(1)
    expect(input.selectionEnd).toBe(4)
    input.remove(); trigger.remove()
  })
})
