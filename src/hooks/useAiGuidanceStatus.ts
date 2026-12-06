import { useCallback, useEffect, useMemo, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import {
  createCheckingAiGuidanceStatus,
  normalizeAiGuidanceStatus,
  type AiGuidanceFileState,
  type AiGuidanceStatus,
} from '../lib/aiGuidance'

type RawAiGuidanceStatus = Partial<{
  agents_state: AiGuidanceFileState | null
  claude_state: AiGuidanceFileState | null
  gemini_state: AiGuidanceFileState | null
  can_restore: boolean | null
}>

function tauriCall<T>(command: string, args: Record<string, unknown>): Promise<T> {
  return isTauri() ? invoke<T>(command, args) : mockInvoke<T>(command, args)
}

export function useAiGuidanceStatus(
  documentRootPath: string | null | undefined,
  refreshKey = '',
): { status: AiGuidanceStatus; refresh: () => Promise<AiGuidanceStatus> } {
  const checkingStatus = useMemo(() => createCheckingAiGuidanceStatus(), [])
  const statusRequest = useMemo(() => ({ refreshKey, documentRootPath }), [refreshKey, documentRootPath])
  const [status, setStatus] = useState<AiGuidanceStatus>(() => createCheckingAiGuidanceStatus())

  const refresh = useCallback(async () => {
    if (!documentRootPath) {
      return checkingStatus
    }

    try {
      const result = await tauriCall<RawAiGuidanceStatus>('get_ai_guidance_status', {
        documentRootPath,
      })
      const normalized = normalizeAiGuidanceStatus(result)
      setStatus(normalized)
      return normalized
    } catch {
      const checking = createCheckingAiGuidanceStatus()
      setStatus(checking)
      return checking
    }
  }, [checkingStatus, documentRootPath])

  useEffect(() => {
    let cancelled = false

    if (!statusRequest.documentRootPath) return

    tauriCall<RawAiGuidanceStatus>('get_ai_guidance_status', { documentRootPath: statusRequest.documentRootPath })
      .then((result) => {
        if (!cancelled) {
          setStatus(normalizeAiGuidanceStatus(result))
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus(createCheckingAiGuidanceStatus())
        }
      })

    return () => { cancelled = true }
  }, [statusRequest])

  return {
    status: documentRootPath ? status : checkingStatus,
    refresh,
  }
}
