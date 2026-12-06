import { loadDocumentLocations, saveDocumentLocations } from './documentLocationsStore'

type State = Awaited<ReturnType<typeof loadDocumentLocations>>
type Change = (current: State) => State | Promise<State>

function isConflict(error: unknown) {
  return error === 'DOCUMENT_LOCATIONS_CONFLICT'
    || (error instanceof Error && error.message === 'DOCUMENT_LOCATIONS_CONFLICT')
}

function applyChange(base: State, current: State, change: Change, attempt: number): Promise<State> {
  return Promise.resolve().then(() => change(base)).then(next => {
    if (next === base) return base
    const updateSelection = next.selectedRoot !== base.selectedRoot
    return saveDocumentLocations(next.folders, next.selectedRoot, base.folders, updateSelection)
      .then(committed => ({ ...committed, selectedRoot: updateSelection ? committed.selectedRoot : current.selectedRoot }))
      .catch(error => {
        if (!isConflict(error) || attempt >= 2) throw error
        return loadDocumentLocations().then(latest =>
          applyChange({ ...latest, selectedRoot: current.selectedRoot }, current, change, attempt + 1),
        )
      })
  })
}

export function updateDocumentLocations(current: State, change: Change): Promise<State> {
  return applyChange(current, current, change, 0)
}
