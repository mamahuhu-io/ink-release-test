import { useState, useCallback } from 'react'

export function useDialogs() {
  const [showQuickOpen, setShowQuickOpen] = useState(false)
  const [showCommandPalette, setShowCommandPalette] = useState(false)
  const [showAIChat, setShowAIChat] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showCloneRepository, setShowCloneRepository] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [showConflictResolver, setShowConflictResolver] = useState(false)
  const openQuickOpen = useCallback(() => setShowQuickOpen(true), [])
  const closeQuickOpen = useCallback(() => setShowQuickOpen(false), [])
  const openCommandPalette = useCallback(() => setShowCommandPalette(true), [])
  const closeCommandPalette = useCallback(() => setShowCommandPalette(false), [])
  const openSettings = useCallback(() => setShowSettings(true), [])
  const closeSettings = useCallback(() => setShowSettings(false), [])
  const openCloneRepository = useCallback(() => setShowCloneRepository(true), [])
  const closeCloneRepository = useCallback(() => setShowCloneRepository(false), [])
  const openAIChat = useCallback(() => setShowAIChat(true), [])
  const closeAIChat = useCallback(() => setShowAIChat(false), [])
  const toggleAIChat = useCallback(() => setShowAIChat((c) => !c), [])
  const openSearch = useCallback(() => setShowSearch(true), [])
  const closeSearch = useCallback(() => setShowSearch(false), [])
  const openConflictResolver = useCallback(() => setShowConflictResolver(true), [])
  const closeConflictResolver = useCallback(() => setShowConflictResolver(false), [])
  return {
    showQuickOpen, openQuickOpen, closeQuickOpen,
    showCommandPalette, openCommandPalette, closeCommandPalette,
    showAIChat, openAIChat, closeAIChat, toggleAIChat,
    showSettings, openSettings, closeSettings,
    showCloneRepository, openCloneRepository, closeCloneRepository,
    showSearch, openSearch, closeSearch,
    showConflictResolver, openConflictResolver, closeConflictResolver,
  }
}
