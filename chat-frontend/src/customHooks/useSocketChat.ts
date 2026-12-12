import { useCallback, useEffect, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'
import { createChatSocket } from '../socket/socketClient'
import type { IncomingRoomMessage, SocketConnectionStatus } from '../types/chat'

interface UseSocketChatOptions {
  token: string | null
  onRoomMessage?: (message: IncomingRoomMessage) => void
  onRoomError?: (message: string) => void
}

export const useSocketChat = ({
  token,
  onRoomMessage,
  onRoomError,
}: UseSocketChatOptions) => {
  const socketRef = useRef<Socket | null>(null)
  const onRoomMessageRef = useRef(onRoomMessage)
  const onRoomErrorRef = useRef(onRoomError)
  const [rawStatus, setRawStatus] = useState<SocketConnectionStatus>(() =>
    token ? 'connecting' : 'disconnected',
  )
  const [socketError, setSocketError] = useState<string | null>(null)

  useEffect(() => {
    onRoomMessageRef.current = onRoomMessage
  }, [onRoomMessage])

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

    const handleRoomError = (payload: { message?: string } | undefined) => {
      if (payload?.message) {
        onRoomErrorRef.current?.(payload.message)
      }
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('connect_error', handleConnectError)
    socket.on('new-msg', handleRoomMessage)
    socket.on('room-error', handleRoomError)

    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('connect_error', handleConnectError)
      socket.off('new-msg', handleRoomMessage)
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

  const leaveRoom = useCallback((roomName: string): void => {
    const trimmedRoom = roomName.trim()
    const socket = socketRef.current
    if (!trimmedRoom || !socket || !socket.connected) {
      return
    }

    socket.emit('leave-room', trimmedRoom)
  }, [])

  const sendRoomMessage = useCallback(
    (roomName: string, message: string): void => {
      const trimmedRoom = roomName.trim()
      const trimmedMessage = message.trim()
      const socket = socketRef.current

      if (!socket || !socket.connected) {
        throw new Error('Socket is not connected.')
      }

      if (!trimmedRoom) {
        throw new Error('Room ID is required.')
      }

      if (!trimmedMessage) {
        throw new Error('Message cannot be empty.')
      }

      socket.emit('new-msg', {
        roomName: trimmedRoom,
        message: trimmedMessage,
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
    leaveRoom,
    sendRoomMessage,
    disconnect,
  }
}
