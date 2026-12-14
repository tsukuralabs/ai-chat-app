import { useCallback, useEffect, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'
import { createChatSocket } from '../socket/socketClient'
import type {
  BackendGroupMessage,
  IncomingReceiveMessage,
  IncomingRoomMessage,
  SocketAckResponse,
  SocketConnectionStatus,
  SocketJoinRoomAck,
} from '../types/chat'

interface UseSocketChatOptions {
  token: string | null
  onRoomMessage?: (message: IncomingRoomMessage) => void
  onGroupMessage?: (message: BackendGroupMessage) => void
  onReceiveMessage?: (message: IncomingReceiveMessage) => void
  onRoomError?: (message: string) => void
}

export const useSocketChat = ({
  token,
  onRoomMessage,
  onGroupMessage,
  onReceiveMessage,
  onRoomError,
}: UseSocketChatOptions) => {
  const socketRef = useRef<Socket | null>(null)
  const onRoomMessageRef = useRef(onRoomMessage)
  const onGroupMessageRef = useRef(onGroupMessage)
  const onReceiveMessageRef = useRef(onReceiveMessage)
  const onRoomErrorRef = useRef(onRoomError)
  const [rawStatus, setRawStatus] = useState<SocketConnectionStatus>(() =>
    token ? 'connecting' : 'disconnected',
  )
  const [socketError, setSocketError] = useState<string | null>(null)

  useEffect(() => {
    onRoomMessageRef.current = onRoomMessage
  }, [onRoomMessage])

  useEffect(() => {
    onGroupMessageRef.current = onGroupMessage
  }, [onGroupMessage])

  useEffect(() => {
    onReceiveMessageRef.current = onReceiveMessage
  }, [onReceiveMessage])

  useEffect(() => {
    onRoomErrorRef.current = onRoomError
  }, [onRoomError])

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

    const handleRoomMessage = (payload: IncomingRoomMessage) => {
      onRoomMessageRef.current?.(payload)
    }

    const handleGroupMessage = (payload: BackendGroupMessage) => {
      onGroupMessageRef.current?.(payload)
    }

    const handleReceiveMessage = (payload: IncomingReceiveMessage) => {
      console.log('Socket receive_message payload (S3 URL):', payload)
      onReceiveMessageRef.current?.(payload)
    }

    const handleRoomError = (payload: { message?: string } | undefined) => {
      if (payload?.message) {
        onRoomErrorRef.current?.(payload.message)
      }
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('connect_error', handleConnectError)
    socket.on('new-msg', handleRoomMessage)
    socket.on('new-group-message', handleGroupMessage)
    socket.on('receive_message', handleReceiveMessage)
    socket.on('room-error', handleRoomError)

    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('connect_error', handleConnectError)
      socket.off('new-msg', handleRoomMessage)
      socket.off('new-group-message', handleGroupMessage)
      socket.off('receive_message', handleReceiveMessage)
      socket.off('room-error', handleRoomError)
      socket.disconnect()
      if (socketRef.current === socket) {
        socketRef.current = null
      }
    }
  }, [token])

  const connectionStatus: SocketConnectionStatus = token
    ? rawStatus
    : 'disconnected'

  const joinRoom = useCallback((roomName: string): boolean => {
    const trimmedRoom = roomName.trim()
    const socket = socketRef.current
    if (!trimmedRoom || !socket || !socket.connected) {
      return false
    }

    socket.emit('join-room', trimmedRoom)
    return true
  }, [])

  const joinRoomAsync = useCallback((roomName: string): Promise<SocketJoinRoomAck> => {
    const trimmedRoom = roomName.trim()
    const socket = socketRef.current

    if (!trimmedRoom) {
      return Promise.resolve({
        success: false,
        message: 'Room name is required.',
      })
    }

    if (!socket || !socket.connected) {
      return Promise.resolve({
        success: false,
        message: 'Socket is not connected.',
      })
    }

    return new Promise((resolve) => {
      let settled = false
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true
          resolve({
            success: false,
            message: 'Timed out while joining room.',
          })
        }
      }, 8000)

      socket.emit('join-room', trimmedRoom, (ack?: SocketJoinRoomAck) => {
        if (settled) return
        settled = true
        window.clearTimeout(timer)
        resolve(ack ?? { success: true, roomName: trimmedRoom })
      })
    })
  }, [])

  const leaveRoom = useCallback((roomName: string): void => {
    const trimmedRoom = roomName.trim()
    const socket = socketRef.current
    if (!trimmedRoom || !socket || !socket.connected) {
      return
    }

    socket.emit('leave-room', trimmedRoom)
  }, [])

  const sendRoomMessage = useCallback(
    (
      roomName: string,
      message: string,
      options?: { attachmentId?: string; clientMessageId?: string },
    ): Promise<IncomingRoomMessage | void> => {
      const trimmedRoom = roomName.trim()
      const trimmedMessage = message.trim()
      const attachmentId = options?.attachmentId?.trim()
      const socket = socketRef.current

      if (!socket || !socket.connected) {
        throw new Error('Socket is not connected.')
      }

      if (!trimmedRoom) {
        throw new Error('Room ID is required.')
      }

      if (!trimmedMessage && !attachmentId) {
        throw new Error('Message cannot be empty.')
      }

      if (!attachmentId) {
        socket.emit('new-msg', {
          roomName: trimmedRoom,
          message: trimmedMessage,
          ...(options?.clientMessageId
            ? { clientMessageId: options.clientMessageId }
            : {}),
        })
        return Promise.resolve()
      }

      return new Promise((resolve, reject) => {
        let settled = false
        const timer = window.setTimeout(() => {
          if (!settled) {
            settled = true
            reject(new Error('Timed out while sending attachment message.'))
          }
        }, 8000)

        socket.emit(
          'new-msg',
          {
            roomName: trimmedRoom,
            message: trimmedMessage,
            attachmentId,
            ...(options?.clientMessageId
              ? { clientMessageId: options.clientMessageId }
              : {}),
          },
          (ack?: SocketAckResponse<IncomingRoomMessage>) => {
            if (settled) return
            settled = true
            window.clearTimeout(timer)
            if (!ack?.success || !ack.data) {
              reject(new Error(ack?.message || 'Failed to send room attachment.'))
              return
            }
            resolve(ack.data)
          },
        )
      })
    },
    [],
  )

  const sendGroupMessage = useCallback(
    (
      groupId: number,
      message: string,
      attachmentId?: string,
    ): Promise<BackendGroupMessage> => {
      const trimmedMessage = message.trim()
      const normalizedAttachmentId = attachmentId?.trim()
      const socket = socketRef.current

      if (!socket || !socket.connected) {
        return Promise.reject(new Error('Socket is not connected.'))
      }

      if (!Number.isInteger(groupId) || groupId <= 0) {
        return Promise.reject(new Error('Valid groupId is required.'))
      }

      if (!trimmedMessage && !normalizedAttachmentId) {
        return Promise.reject(new Error('Message cannot be empty.'))
      }

      return new Promise((resolve, reject) => {
        let settled = false
        const timer = window.setTimeout(() => {
          if (!settled) {
            settled = true
            reject(new Error('Timed out while sending group message.'))
          }
        }, 8000)

        socket.emit(
          'send-group-message',
          {
            groupId,
            message: trimmedMessage,
            text: trimmedMessage,
            ...(normalizedAttachmentId
              ? { attachmentId: normalizedAttachmentId }
              : {}),
          },
          (ack?: SocketAckResponse<BackendGroupMessage>) => {
            if (settled) return
            settled = true
            window.clearTimeout(timer)

            if (!ack?.success || !ack.data) {
              reject(new Error(ack?.message || 'Failed to send group message.'))
              return
            }

            resolve(ack.data)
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
    joinRoom,
    joinRoomAsync,
    leaveRoom,
    sendRoomMessage,
    sendGroupMessage,
    disconnect,
  }
}
