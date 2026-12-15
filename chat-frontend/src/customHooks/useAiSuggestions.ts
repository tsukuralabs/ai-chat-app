import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { predictTypingApi, smartRepliesApi } from '../api/chatApi'
import type {
  AiContextMessage,
  AiUserStyle,
  ChatMessage,
} from '../types/chat'

const PREDICT_TYPING_DEBOUNCE_MS = 350
const MAX_CONTEXT_MESSAGES = 6
const MAX_SAMPLE_MESSAGES = 5

/**
 * Appends a predictive typing continuation onto the current draft text
 * without duplicating spaces or adding extra spaces before punctuation.
 */
export function appendTypingSuggestion(
  draft: string,
  suggestion: string,
): string {
  const trimmedSuggestion = suggestion.trim()
  if (!trimmedSuggestion) return draft
  if (!draft) return trimmedSuggestion

  const needsSpace =
    !/\s$/.test(draft) && !/^[.,!?;:'")\]}]/.test(trimmedSuggestion)
  return `${draft}${needsSpace ? ' ' : ''}${trimmedSuggestion}`
}

function buildContextMessages(
  messages: ChatMessage[],
  limit = MAX_CONTEXT_MESSAGES,
): AiContextMessage[] {
  return messages
    .filter((msg) => msg.text.trim().length > 0)
    .slice(-limit)
    .map((msg) => ({
      sender: msg.isOwn ? ('me' as const) : ('other' as const),
      text: msg.text.trim().slice(0, 200),
    }))
}

function buildUserStyle(messages: ChatMessage[]): AiUserStyle | null {
  const sampleMessages = messages
    .filter((msg) => msg.isOwn && msg.text.trim().length > 0)
    .slice(-MAX_SAMPLE_MESSAGES)
    .map((msg) => msg.text.trim().slice(0, 120))

  if (sampleMessages.length === 0) {
    return null
  }

  return { sampleMessages }
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException
    ? err.name === 'AbortError'
    : err instanceof Error && err.name === 'AbortError'
}

export interface UseAiSuggestionsOptions {
  roomId: string | null
  messages: ChatMessage[]
  draft: string
  token?: string | null
  disabled?: boolean
}

interface TypingSuggestionState {
  roomId: string | null
  draft: string
  suggestions: string[]
  loading: boolean
}

interface SmartReplyState {
  incomingKey: string | null
  replies: string[]
  loading: boolean
}

/**
 * Manages debounced predictive typing continuations (`/predict-typing`) and
 * contextual smart replies (`/smart-replies`) for the active chat room.
 */
export function useAiSuggestions({
  roomId,
  messages,
  draft,
  token,
  disabled = false,
}: UseAiSuggestionsOptions) {
  const [typingState, setTypingState] = useState<TypingSuggestionState>({
    roomId: null,
    draft: '',
    suggestions: [],
    loading: false,
  })
  const [smartReplyState, setSmartReplyState] = useState<SmartReplyState>({
    incomingKey: null,
    replies: [],
    loading: false,
  })

  const predictAbortRef = useRef<AbortController | null>(null)
  const smartReplyAbortRef = useRef<AbortController | null>(null)
  const acceptedDraftRef = useRef<string | null>(null)
  const fetchedIncomingKeyRef = useRef<string | null>(null)

  const recentContext = useMemo(
    () => buildContextMessages(messages),
    [messages],
  )
  const smartReplyContext = useMemo(
    () => buildContextMessages(messages.slice(0, -1)),
    [messages],
  )
  const userStyle = useMemo(() => buildUserStyle(messages), [messages])

  const recentContextRef = useRef(recentContext)
  const smartReplyContextRef = useRef(smartReplyContext)
  const userStyleRef = useRef(userStyle)

  useEffect(() => {
    recentContextRef.current = recentContext
  }, [recentContext])

  useEffect(() => {
    smartReplyContextRef.current = smartReplyContext
  }, [smartReplyContext])

  useEffect(() => {
    userStyleRef.current = userStyle
  }, [userStyle])

  const latestMessage =
    messages.length > 0 ? messages[messages.length - 1] : null

  const latestIncoming = useMemo(() => {
    if (!roomId || !latestMessage || latestMessage.isOwn) {
      return null
    }
    const text = latestMessage.text.trim()
    if (!text) {
      return null
    }
    return {
      key: `${roomId}:${latestMessage.id}:${text}`,
      text: text.slice(0, 500),
    }
  }, [latestMessage, roomId])

  const isPredictEligible =
    !disabled && Boolean(roomId) && draft.trim().length >= 2

  // Debounced predictive typing suggestions
  useEffect(() => {
    predictAbortRef.current?.abort()
    predictAbortRef.current = null

    if (!isPredictEligible || !roomId) {
      return
    }

    if (acceptedDraftRef.current === draft) {
      return
    }
    acceptedDraftRef.current = null

    const controller = new AbortController()
    predictAbortRef.current = controller

    const timerId = window.setTimeout(() => {
      if (controller.signal.aborted) return

      setTypingState((prev) => ({
        roomId,
        draft,
        suggestions:
          prev.roomId === roomId && prev.draft === draft ? prev.suggestions : [],
        loading: true,
      }))

      void predictTypingApi(
        {
          draftText: draft,
          recentMessages: recentContextRef.current,
          userStyle: userStyleRef.current,
        },
        { token, signal: controller.signal },
      )
        .then((res) => {
          if (controller.signal.aborted) return
          const suggestions = Array.isArray(res.suggestions)
            ? res.suggestions.filter(
                (item): item is string =>
                  typeof item === 'string' && item.trim().length > 0,
              )
            : []
          setTypingState({
            roomId,
            draft,
            suggestions,
            loading: false,
          })
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || isAbortError(err)) return
          setTypingState({
            roomId,
            draft,
            suggestions: [],
            loading: false,
          })
        })
    }, PREDICT_TYPING_DEBOUNCE_MS)

    return () => {
      window.clearTimeout(timerId)
      controller.abort()
    }
  }, [draft, isPredictEligible, roomId, token])

  // Contextual smart replies for the latest incoming text message
  useEffect(() => {
    smartReplyAbortRef.current?.abort()
    smartReplyAbortRef.current = null

    if (disabled || !roomId || !latestIncoming) {
      fetchedIncomingKeyRef.current = null
      return
    }

    if (fetchedIncomingKeyRef.current === latestIncoming.key) {
      return
    }

    const controller = new AbortController()
    smartReplyAbortRef.current = controller
    const targetKey = latestIncoming.key
    const incomingText = latestIncoming.text
    fetchedIncomingKeyRef.current = targetKey

    const timerId = window.setTimeout(() => {
      if (controller.signal.aborted) return

      setSmartReplyState((prev) => ({
        incomingKey: targetKey,
        replies: prev.incomingKey === targetKey ? prev.replies : [],
        loading: true,
      }))

      void smartRepliesApi(
        {
          incomingMessage: incomingText,
          recentMessages: smartReplyContextRef.current,
          userStyle: userStyleRef.current,
        },
        { token, signal: controller.signal },
      )
        .then((res) => {
          if (controller.signal.aborted) return
          const replies = Array.isArray(res.replies)
            ? res.replies.filter(
                (item): item is string =>
                  typeof item === 'string' && item.trim().length > 0,
              )
            : []
          setSmartReplyState({
            incomingKey: targetKey,
            replies,
            loading: false,
          })
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || isAbortError(err)) {
            if (fetchedIncomingKeyRef.current === targetKey) {
              fetchedIncomingKeyRef.current = null
            }
            return
          }
          setSmartReplyState({
            incomingKey: targetKey,
            replies: [],
            loading: false,
          })
        })
    }, 0)

    return () => {
      window.clearTimeout(timerId)
      controller.abort()
    }
  }, [disabled, latestIncoming, roomId, token])

  const markTypingSuggestionAccepted = useCallback(
    (nextDraft: string) => {
      acceptedDraftRef.current = nextDraft
      predictAbortRef.current?.abort()
      predictAbortRef.current = null
      setTypingState({
        roomId,
        draft: nextDraft,
        suggestions: [],
        loading: false,
      })
    },
    [roomId],
  )

  const clearSmartReplies = useCallback(() => {
    smartReplyAbortRef.current?.abort()
    smartReplyAbortRef.current = null
    setSmartReplyState((prev) => ({
      ...prev,
      replies: [],
      loading: false,
    }))
  }, [])

  const typingSuggestions =
    isPredictEligible &&
    typingState.roomId === roomId &&
    typingState.draft === draft
      ? typingState.suggestions
      : []

  const loadingTypingSuggestions =
    isPredictEligible &&
    typingState.roomId === roomId &&
    typingState.draft === draft &&
    typingState.loading

  const smartReplies =
    !disabled &&
    latestIncoming &&
    smartReplyState.incomingKey === latestIncoming.key
      ? smartReplyState.replies
      : []

  const loadingSmartReplies =
    !disabled &&
    Boolean(latestIncoming) &&
    smartReplyState.incomingKey === latestIncoming?.key &&
    smartReplyState.loading

  return {
    typingSuggestions,
    loadingTypingSuggestions,
    smartReplies,
    loadingSmartReplies,
    markTypingSuggestionAccepted,
    clearSmartReplies,
  }
}
