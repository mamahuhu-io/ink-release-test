export function installFixtureDesktopBridgeInBrowser(): void {
  type Draft = { id: string; revision: number; source: { content: string; suggestedName: string | null; suggestedDirectory: string | null } }
  const plans = new Map<string, { token: string; path: string; replace: boolean }>()
  const bound = new Map<string, { path: string; revision: number }>()
  const call = (command: string, args?: Record<string, unknown>) => {
    const handlers = new Map([
      ['read_document_source', window.__mockHandlers?.read_document_source],
      ['read_file_entry', window.__mockHandlers?.read_file_entry],
      ['create_document_source', window.__mockHandlers?.create_document_source],
      ['save_document_source', window.__mockHandlers?.save_document_source],
    ])
    const handler = handlers.get(command)
    if (!handler) throw new Error(`Missing fixture handler: ${command}`)
    return handler(args)
  }
  const draftKey = 'ink:browser-drafts:v1'
  const drafts = (): Draft[] => JSON.parse(localStorage.getItem(draftKey) ?? '[]') as Draft[]
  const storeDrafts = (items: Draft[]) => localStorage.setItem(draftKey, JSON.stringify(items))
  const dispatchBrowserMenuCommand =
    window.__inkTest?.dispatchBrowserMenuCommand
    ?? (() => { throw new Error('Ink test bridge is missing dispatchBrowserMenuCommand') })

  const specialHandlers: Record<string, (args?: Record<string, unknown>) => unknown> = {
    'plugin:dialog|save': args => {
      const options = args?.options as { title?: string; defaultPath?: string }
      return window.prompt(options.title ?? 'Save', options.defaultPath)
    },
    discard_document_draft: args => {
      const snapshot = drafts().find(item => item.id === args?.id)
      if (!snapshot || snapshot.revision !== args?.expected) throw new Error('DRAFT_REVISION_CONFLICT')
      storeDrafts(drafts().filter(item => item.id !== args?.id))
    },
    'plugin:dialog|message': args => {
      const choices = (args?.buttons as { YesNoCancelCustom?: string[] })?.YesNoCancelCustom
      if (choices) return window.prompt(`${String(args?.message)}\n${choices.join(' / ')}`, choices[2])
      const buttons = (args?.buttons as { OkCancelCustom?: string[] })?.OkCancelCustom ?? ['Yes', 'No']
      return window.confirm(String(args?.message)) ? buttons[0] : buttons[1]
    },
    document_draft_save_hint: () => null,
    prepare_document_draft_save: async args => {
      const path = String(args?.path)
      const replace = await Promise.resolve().then(() => call('read_document_source', { path })).then(() => true, () => false)
      const plan = { token: crypto.randomUUID(), path, replace }
      plans.set(String(args?.id), plan)
      return plan
    },
    export_document_draft_assets: () => [],
    commit_document_draft_save: async args => {
      const request = args?.request as { id: string; token: string; expected: number; content: string }
      const plan = plans.get(request.id)
      if (!plan || plan.token !== request.token) throw new Error('DRAFT_SAVE_EXPIRED')
      await call(plan.replace ? 'save_document_source' : 'create_document_source', { path: plan.path, content: request.content })
      plan.replace = true
    },
    finish_document_draft_save: async args => {
      const id = String(args?.id); const plan = plans.get(id)
      if (!plan || plan.token !== args?.token) throw new Error('DRAFT_SAVE_EXPIRED')
      const entry = await call('read_file_entry', { path: plan.path })
      bound.set(id, { path: plan.path, revision: Number(args?.revision) })
      storeDrafts(drafts().filter(item => item.id !== id))
      return entry
    },
    write_managed_document: async args => {
      const id = String(args?.id); const file = bound.get(id)
      if (!file || file.revision !== args?.expected) throw new Error('DRAFT_REVISION_CONFLICT')
      const source = args?.source as Draft['source']
      await call('save_document_source', { path: file.path, content: source.content })
      file.revision += 1
      return { id, revision: file.revision, source }
    },
    restore_document_drafts: () => drafts(),
    create_document_draft: args => {
      const snapshot = { id: crypto.randomUUID(), revision: 0, source: args?.source as Draft['source'] }
      storeDrafts([...drafts(), snapshot])
      return snapshot
    },
    write_document_draft: args => {
      const current = drafts()
      const selected = current.find(item => item.id === args?.id)
      if (!selected || selected.revision !== args?.expected) throw new Error('DRAFT_REVISION_CONFLICT')
      const snapshot = { ...selected, revision: selected.revision + 1, source: args?.source as Draft['source'] }
      storeDrafts(current.map(item => item.id === snapshot.id ? snapshot : item))
      return snapshot
    },
    close_document_draft: args => storeDrafts(drafts().filter(item => item.id !== args?.id || item.source.content.trim())),
    maintain_document_draft: () => null,
    trigger_menu_command: (args) => {
      dispatchBrowserMenuCommand(String(args?.id ?? ''))
      return null
    },
  }

  const invoke = (command: string, args?: Record<string, unknown>) => {
    const handler = specialHandlers[command] ?? window.__mockHandlers?.[command]
    if (!handler) throw new Error(`Unhandled invoke: ${command}`)
    return handler(args)
  }

  Object.defineProperty(window, '__TAURI__', {
    configurable: true,
    value: {},
  })
  Object.defineProperty(window, '__TAURI_INTERNALS__', {
    configurable: true,
    value: { invoke },
  })
}
