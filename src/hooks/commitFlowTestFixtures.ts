import type { Mock } from 'vitest'
import type { AiTarget } from '../lib/aiTargets'
import type { ModifiedFile } from '../types'

export function createDeferred<T>() {
  let resolveDeferred: (value: T | PromiseLike<T>) => void = () => {}
  let rejectDeferred: (reason?: unknown) => void = () => {}
  const promise = new Promise<T>((resolve, reject) => {
    resolveDeferred = resolve
    rejectDeferred = reject
  })
  return { promise, reject: rejectDeferred, resolve: resolveDeferred }
}

export const testAuthorIdentity = {
  name: 'Test User',
  email: 'test@example.com',
  source: 'global',
  warning: null,
}

export const apiTarget: Extract<AiTarget, { kind: 'api_model' }> = {
  kind: 'api_model',
  id: 'model:openai/gpt-4.1',
  label: 'OpenAI · GPT-4.1',
  shortLabel: 'GPT-4.1',
  provider: {
    id: 'openai',
    name: 'OpenAI',
    kind: 'open_ai',
    api_key_storage: 'env',
    api_key_env_var: 'OPENAI_API_KEY',
    models: [],
  },
  model: {
    id: 'gpt-4.1',
    display_name: 'GPT-4.1',
    capabilities: { streaming: true, tools: false, vision: false, json_mode: false, reasoning: false },
  },
}

export function modifiedFile(relativePath: string, status: ModifiedFile['status'] = 'modified'): ModifiedFile {
  return { path: `/vault/${relativePath}`, relativePath, status }
}

export function resetCommitFlowTestMocks({ mockTrackEvent, mockInvokeFn, streamAiModelMock }: {
  mockTrackEvent: Mock
  mockInvokeFn: Mock
  streamAiModelMock: Mock
}) {
    mockTrackEvent.mockReset()
    mockInvokeFn.mockReset()
    streamAiModelMock.mockReset()
    streamAiModelMock.mockResolvedValue(undefined)
    mockInvokeFn.mockImplementation((command: string) => {
      if (command === 'git_commit') return Promise.resolve('[main abc1234] test commit')
      if (command === 'git_author_identity') return Promise.resolve(testAuthorIdentity)
      if (command === 'git_push') return Promise.resolve({ status: 'ok', message: 'Pushed to remote' })
      if (command === 'get_file_diff') return Promise.resolve('diff unavailable')
      throw new Error(`Unexpected command: ${command}`)
    })
}
