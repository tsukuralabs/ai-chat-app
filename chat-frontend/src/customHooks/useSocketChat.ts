import { useCallback, useEffect, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'
import { createChatSocket } from '../socket/socketClient'
import type {
  BackendMessage,
  SocketAckResponse,
  SocketConnectionStatus,
} from '../types/chat'

interface UseSocketChatOptions {
  token: string | null
  onNewMessage?: (message: BackendMessage) => void
}

const SOCKET_ACK_TIMEOUT_MS = 10000

export const useSocketChat = ({
  token,
  onNewMessage,
}: UseSocketChatOptions) => {
  const socketRef = useRef<Socket | null>(null)
  const onNewMessageRef = useRef(onNewMessage)
  const [rawStatus, setRawStatus] = useState<SocketConnectionStatus>(() =>
    token ? 'connecting' : 'disconnected',
  )
  const [socketError, setSocketError] = useState<string | null>(null)

  useEffect(() => {
    onNewMessageRef.current = onNewMessage
  }, [onNewMessage])

  useEffect(() => {
    if (!token) {
      socketRef.current?.disconnect()
      socketRef.current = null
      return
    }

    const socket = createChatSocket(token)
    socketRef.current = socket

    const handleConnect = () => {
      setRawStatus('connected')
      setSocketError(null)
    }

    const handleDisconnect = () => {
      setRawStatus('disconnected')
    }

    const handleConnectError = (err: Error) => {
      setRawStatus('error')
      setSocketError(err.message || 'Socket connection failed.')
    }

    const handleNewMessage = (payload: BackendMessage) => {
      onNewMessageRef.current?.(payload)
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('connect_error', handleConnectError)
    socket.on('new_message', handleNewMessage)

    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('connect_error', handleConnectError)
      socket.off('new_message', handleNewMessage)
      socket.disconnect()
      if (socketRef.current === socket) {
        socketRef.current = null
      }
    }
  }, [token])

  const connectionStatus: SocketConnectionStatus = token
    ? rawStatus
    : 'disconnected'

  const sendMessage = useCallback(
    (message: string): Promise<BackendMessage> => {
      return new Promise((resolve, reject) => {
        const socket = socketRef.current
        if (!socket || !socket.connected) {
          reject(new Error('Socket is not connected.'))
          return
        }

        let settled = false
        const timer = window.setTimeout(() => {
          if (!settled) {
            settled = true
            reject(new Error('Message send timed out.'))
          }
        }, SOCKET_ACK_TIMEOUT_MS)

        socket.emit(
          'send_message',
          { message },
          (response?: SocketAckResponse<BackendMessage>) => {
            if (settled) return
            settled = true
            window.clearTimeout(timer)

            if (response?.success && response.data) {
              resolve(response.data)
            } else {
              reject(new Error(response?.message || 'Failed to send message.'))
            }
          },
        )
      })
    },
    [],
  )

  const disconnect = useCallback(() => {
    socketRef.current?.disconnect()
    socketRef.current = null
    setRawStatus('disconnected')
  }, [])

  return {
    connectionStatus,
    socketError: token ? socketError : null,
    isConnected: connectionStatus === 'connected',
    sendMessage,
    disconnect,
  }
}
