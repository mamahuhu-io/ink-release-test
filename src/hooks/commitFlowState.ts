import { useCallback, useMemo, useRef, useState } from 'react';
import type { GitAuthorIdentity } from '../types';
import { createTranslator, type AppLocale } from '../lib/i18n';
import { cachedGitAuthorIdentity } from './commitFlowOperations'
import type { CommitMode, AuthorIdentityLoaderConfig } from './commitFlowOperations'

function useAuthorIdentityLoader(options: AuthorIdentityLoaderConfig) {
  const { authorIdentityCacheRef, authorIdentityInFlightRef, authorIdentityDocumentRootPathRef, setAuthorIdentity } = options
  return useCallback((targetDocumentRootPath: string) => {
    authorIdentityDocumentRootPathRef.current = targetDocumentRootPath

    const cachedIdentity = authorIdentityCacheRef.current.get(targetDocumentRootPath)
    setAuthorIdentity(cachedIdentity ?? null)
    if (cachedIdentity) return

    void cachedGitAuthorIdentity({
      authorIdentityCacheRef,
      authorIdentityInFlightRef,
      documentRootPath: targetDocumentRootPath,
    })
      .then((identity) => {
      if (authorIdentityDocumentRootPathRef.current === targetDocumentRootPath) setAuthorIdentity(identity)
      })
      .catch((err) => {
      console.error('Git author identity failed:', err)
      if (authorIdentityDocumentRootPathRef.current === targetDocumentRootPath) setAuthorIdentity(null)
    })
  }, [authorIdentityCacheRef, authorIdentityInFlightRef, authorIdentityDocumentRootPathRef, setAuthorIdentity])
}

export function useCommitFlowState(locale?: AppLocale) {
  const [showCommitDialog, setShowCommitDialog] = useState(false)
  const [commitMode, setCommitMode] = useState<CommitMode>('push')
  const [authorIdentity, setAuthorIdentity] = useState<GitAuthorIdentity | null>(null)
  const [isOpeningCommitDialog, setOpeningCommitDialog] = useState(false)
  const [generatedCommitMessage, setGeneratedCommitMessage] = useState('')
  const [generatedCommitMessageKey, setGeneratedCommitMessageKey] = useState(0)
  const [isGeneratingCommitMessage, setGeneratingCommitMessage] = useState(false)
  const checkpointInFlightRef = useRef(false)
  const dialogOpeningRef = useRef(false)
  const commitMessageGenerationRef = useRef(false)
  const commitModeDocumentRootPathRef = useRef<string | null>(null)
  const authorIdentityCacheRef = useRef(new Map<string, GitAuthorIdentity>())
  const authorIdentityInFlightRef = useRef(new Map<string, Promise<GitAuthorIdentity>>())
  const authorIdentityDocumentRootPathRef = useRef<string | null>(null)
  const t = useMemo(() => createTranslator(locale), [locale])
  const loadAuthorIdentityForDocumentRootPath = useAuthorIdentityLoader({ authorIdentityCacheRef, authorIdentityInFlightRef, authorIdentityDocumentRootPathRef, setAuthorIdentity })
  return {
    showCommitDialog,
    setShowCommitDialog,
    commitMode,
    setCommitMode,
    authorIdentity,
    setAuthorIdentity,
    isOpeningCommitDialog,
    setOpeningCommitDialog,
    generatedCommitMessage,
    setGeneratedCommitMessage,
    generatedCommitMessageKey,
    setGeneratedCommitMessageKey,
    isGeneratingCommitMessage,
    setGeneratingCommitMessage,
    checkpointInFlightRef,
    dialogOpeningRef,
    commitMessageGenerationRef,
    commitModeDocumentRootPathRef,
    authorIdentityCacheRef,
    authorIdentityInFlightRef,
    authorIdentityDocumentRootPathRef,
    t,
    loadAuthorIdentityForDocumentRootPath,
  }
}
