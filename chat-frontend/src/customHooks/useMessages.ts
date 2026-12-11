import { useCallback, useState } from 'react'
import {
  ApiError,
  checkBackendHealth,
  fetchMessagesApi,
  sendMessageApi,
  type FetchMessagesParams,
} from '../api/chatApi'
import type { BackendMessage } from '../types/chat'

export type { FetchMessagesParams } from '../api/chatApi'

export const useMessages = () => {
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [sendingRest, setSendingRest] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [historyErrorStatus, setHistoryErrorStatus] = useState<number | null>(
    null,
  )

  const verifyHealth = useCallback(async () => {
    try {
      return await checkBackendHealth()
    } catch {
      return null
    }
  }, [])

  const getMessages = useCallback(
    async (params: FetchMessagesParams = {}): Promise<BackendMessage[] | null> => {
      setLoadingHistory(true)
      setHistoryError(null)
      setHistoryErrorStatus(null)

      try {
        const res = await fetchMessagesApi(params)
        return Array.isArray(res.data) ? res.data : []
      } catch (err) {
        if (err instanceof ApiError) {
          setHistoryError(err.message)
          setHistoryErrorStatus(err.status)
        } else if (err instanceof Error) {
          setHistoryError(err.message)
        } else {
          setHistoryError('Failed to load messages.')
        }
        return null
      } finally {
        setLoadingHistory(false)
      }
    },
    [],
  )

  const sendMessageRest = useCallback(
    async (message: string, token?: string | null) => {
      setSendingRest(true)
      try {
        return await sendMessageApi(message, token)
      } finally {
        setSendingRest(false)
      }
    },
    [],
  )

  return {
    loadingHistory,
    sendingRest,
    historyError,
    historyErrorStatus,
    clearHistoryError: () => {
      setHistoryError(null)
      setHistoryErrorStatus(null)
    },
    verifyHealth,
    getMessages,
    sendMessageRest,
  }
}
