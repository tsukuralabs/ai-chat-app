import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { translateMessageApi } from '../api/chatApi'
import type { CachedMessageTranslation, ChatMessage } from '../types/chat'
import { resolveChatMessageMedia } from '../utils/chat'

export const TRANSLATION_LANGUAGE_OPTIONS = [
  'English',
  'Hindi',
  'Marathi',
  'Spanish',
  'French',
  'German',
  'Arabic',
  'Japanese',
  'Portuguese',
] as const

const MAX_CACHED_TRANSLATIONS = 300
const MAX_CONCURRENT_TRANSLATIONS = 3

function getLanguageStorageKey(userKey: string): string {
  return `chatmate:preferred-language:${userKey}`
}

function getCacheStorageKey(userKey: string): string {
  return `chatmate:message-translations:${userKey}`
}

function loadPreferredLanguage(storageKey: string): string | null {
  try {
    const raw = localStorage.getItem(storageKey)?.trim()
    if (!raw || raw.toLowerCase() === 'original') {
      return null
    }
    return raw
  } catch {
    return null
  }
}

function loadTranslationCache(
  storageKey: string,
): Record<string, CachedMessageTranslation> {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, CachedMessageTranslation>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveTranslationCache(
  storageKey: string,
  cache: Record<string, CachedMessageTranslation>,
): void {
  try {
    const entries = Object.entries(cache)
    const trimmed =
      entries.length > MAX_CACHED_TRANSLATIONS
        ? Object.fromEntries(entries.slice(-MAX_CACHED_TRANSLATIONS))
        : cache
    localStorage.setItem(storageKey, JSON.stringify(trimmed))
  } catch {
    // Ignore localStorage quota errors.
  }
}

export function buildTranslationCacheKey(
  message: Pick<ChatMessage, 'id' | 'msgId'>,
  captionText: string,
  targetLanguage: string,
): string {
  const messageKey =
    message.msgId !== undefined
      ? `msg:${message.msgId}`
      : `id:${message.id}:${captionText}`
  return `${messageKey}::${targetLanguage.trim().toLowerCase()}`
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException
    ? err.name === 'AbortError'
    : err instanceof Error && err.name === 'AbortError'
}

export interface UseMessageTranslationOptions {
  messages: ChatMessage[]
  currentUserId?: number | string
  token?: string | null
}

/**
 * Manages the user's preferred translation language, caches translated messages
 * by `(messageId, targetLanguage)` so original messages are never overwritten,
 * and provides per-message "See original" toggling.
 */
export function useMessageTranslation({
  messages,
  currentUserId,
  token,
}: UseMessageTranslationOptions) {
  const userKey = currentUserId !== undefined ? String(currentUserId) : 'anon'
  const languageStorageKey = getLanguageStorageKey(userKey)
  const cacheStorageKey = getCacheStorageKey(userKey)

  const [preferredLanguage, setPreferredLanguageState] = useState<string | null>(
    () => loadPreferredLanguage(languageStorageKey),
  )
  const [translationCache, setTranslationCache] = useState<
    Record<string, CachedMessageTranslation>
  >(() => loadTranslationCache(cacheStorageKey))
  const [translatingKeys, setTranslatingKeys] = useState<Record<string, boolean>>(
    {},
  )
  const [showOriginalById, setShowOriginalById] = useState<
    Record<string, boolean>
  >({})

  const inFlightKeysRef = useRef<Set<string>>(new Set())
  const failedKeysRef = useRef<Set<string>>(new Set())
  const cacheRef = useRef(translationCache)

  useEffect(() => {
    cacheRef.current = translationCache
  }, [translationCache])

  const setPreferredLanguage = useCallback(
    (nextLanguage: string | null) => {
      const normalized = nextLanguage?.trim() || null
      const finalLanguage =
        normalized && normalized.toLowerCase() !== 'original'
          ? normalized
          : null

      setPreferredLanguageState(finalLanguage)
      setShowOriginalById({})
      failedKeysRef.current.clear()

      try {
        if (finalLanguage) {
          localStorage.setItem(languageStorageKey, finalLanguage)
        } else {
          localStorage.removeItem(languageStorageKey)
        }
      } catch {
        // Ignore localStorage errors.
      }
    },
    [languageStorageKey],
  )

  const toggleOriginalMessage = useCallback((messageId: string) => {
    setShowOriginalById((prev) => ({
      ...prev,
      [messageId]: !prev[messageId],
    }))
  }, [])

  // Build list of incoming text messages needing translation for the active language
  const pendingItems = useMemo(() => {
    if (!preferredLanguage) return []

    const items: Array<{
      cacheKey: string
      captionText: string
      targetLanguage: string
    }> = []

    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const msg = messages[i]
      if (msg.isOwn) continue

      const { captionText } = resolveChatMessageMedia(msg)
      const trimmedCaption = captionText.trim()
      if (!trimmedCaption) continue

      if (
        msg.translatedText &&
        msg.translatedLanguage?.toLowerCase() ===
          preferredLanguage.toLowerCase()
      ) {
        continue
      }

      const cacheKey = buildTranslationCacheKey(
        msg,
        trimmedCaption,
        preferredLanguage,
      )
      if (translationCache[cacheKey]) {
        continue
      }

      items.push({
        cacheKey,
        captionText: trimmedCaption,
        targetLanguage: preferredLanguage,
      })
    }

    return items
  }, [messages, preferredLanguage, translationCache])

  useEffect(() => {
    if (!preferredLanguage || pendingItems.length === 0) {
      return
    }

    const controller = new AbortController()
    const queue = [...pendingItems]

    const timerId = window.setTimeout(() => {
      if (controller.signal.aborted) return

      const runWorker = async () => {
        while (!controller.signal.aborted) {
          const nextItem = queue.shift()
          if (!nextItem) break

          const { cacheKey, captionText, targetLanguage } = nextItem
          if (
            cacheRef.current[cacheKey] ||
            inFlightKeysRef.current.has(cacheKey) ||
            failedKeysRef.current.has(cacheKey)
          ) {
            continue
          }

          inFlightKeysRef.current.add(cacheKey)
          setTranslatingKeys((prev) => ({ ...prev, [cacheKey]: true }))

          try {
            const res = await translateMessageApi(
              { text: captionText, targetLanguage },
              { token, signal: controller.signal },
            )

            if (controller.signal.aborted) break

            const entry: CachedMessageTranslation = {
              translatedText: res.translatedText,
              detectedLanguage: res.detectedLanguage,
              targetLanguage,
              isTranslated: res.isTranslated,
            }

            setTranslationCache((prev) => {
              const updated = { ...prev, [cacheKey]: entry }
              saveTranslationCache(cacheStorageKey, updated)
              return updated
            })
          } catch (err: unknown) {
            if (!controller.signal.aborted && !isAbortError(err)) {
              failedKeysRef.current.add(cacheKey)
            }
          } finally {
            inFlightKeysRef.current.delete(cacheKey)
            setTranslatingKeys((prev) => {
              if (!prev[cacheKey]) return prev
              const next = { ...prev }
              delete next[cacheKey]
              return next
            })
          }
        }
      }

      const workerCount = Math.min(MAX_CONCURRENT_TRANSLATIONS, queue.length)
      for (let i = 0; i < workerCount; i += 1) {
        void runWorker()
      }
    }, 0)

    return () => {
      window.clearTimeout(timerId)
      controller.abort()
    }
  }, [cacheStorageKey, pendingItems, preferredLanguage, token])

  const getMessageTranslationView = useCallback(
    (message: ChatMessage, captionText: string) => {
      const trimmedCaption = captionText.trim()
      if (!trimmedCaption || message.isOwn) {
        return {
          displayText: captionText,
          hasTranslation: false,
          showingOriginal: false,
          isTranslating: false,
          detectedLanguage: null as string | null,
          targetLanguage: null as string | null,
        }
      }

      // Check backend-delivered pre-translated payload first
      if (
        message.translatedText &&
        (!preferredLanguage ||
          message.translatedLanguage?.toLowerCase() ===
            preferredLanguage.toLowerCase()) &&
        message.translatedText.trim() !== trimmedCaption
      ) {
        const showingOriginal = Boolean(showOriginalById[message.id])
        return {
          displayText: showingOriginal ? captionText : message.translatedText,
          hasTranslation: true,
          showingOriginal,
          isTranslating: false,
          detectedLanguage: message.detectedLanguage ?? null,
          targetLanguage: message.translatedLanguage ?? preferredLanguage,
        }
      }

      if (!preferredLanguage) {
        return {
          displayText: captionText,
          hasTranslation: false,
          showingOriginal: false,
          isTranslating: false,
          detectedLanguage: null as string | null,
          targetLanguage: null as string | null,
        }
      }

      const cacheKey = buildTranslationCacheKey(
        message,
        trimmedCaption,
        preferredLanguage,
      )
      const cached = translationCache[cacheKey]
      const isTranslating = Boolean(translatingKeys[cacheKey])

      if (
        cached &&
        cached.isTranslated &&
        cached.translatedText.trim() &&
        cached.translatedText.trim() !== trimmedCaption
      ) {
        const showingOriginal = Boolean(showOriginalById[message.id])
        return {
          displayText: showingOriginal ? captionText : cached.translatedText,
          hasTranslation: true,
          showingOriginal,
          isTranslating,
          detectedLanguage:
            cached.detectedLanguage &&
            cached.detectedLanguage.toLowerCase() !== 'unknown'
              ? cached.detectedLanguage
              : null,
          targetLanguage: cached.targetLanguage,
        }
      }

      return {
        displayText: captionText,
        hasTranslation: false,
        showingOriginal: false,
        isTranslating,
        detectedLanguage: null as string | null,
        targetLanguage: preferredLanguage,
      }
    },
    [preferredLanguage, showOriginalById, translatingKeys, translationCache],
  )

  return {
    preferredLanguage,
    setPreferredLanguage,
    toggleOriginalMessage,
    getMessageTranslationView,
  }
}
