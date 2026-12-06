export interface EditorFindSessionState {
  query: string
  regex: boolean
  caseSensitive: boolean
  open: boolean
  replace: boolean
}

export function createEditorFindSession(initial: Partial<EditorFindSessionState> = {}) {
  let state: EditorFindSessionState = { query: '', regex: false, caseSensitive: false, open: true, replace: false, ...initial }
  return {
    read: (): Readonly<EditorFindSessionState> => state,
    update: (patch: Partial<EditorFindSessionState>) => { state = { ...state, ...patch } },
  }
}

export type EditorFindSession = ReturnType<typeof createEditorFindSession>
