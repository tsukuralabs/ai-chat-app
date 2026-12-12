import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { verifyUserByEmailApi } from '../api/chatApi'
import { useSocketChat } from '../customHooks/useSocketChat'
import type {
  AuthUserSummary,
  ChatMessage,
  ChatUser,
  IncomingRoomMessage,
} from '../types/chat'
import { clearAuthSession, getAuthToken, readCurrentUser } from '../utils/auth'
import {
  createPersonalRoomId,
  createPersonalRoomUser,
  getPersistedChatStorageKey,
  isValidEmail,
  loadPersistedChatState,
  mapRoomMessageToChatMessage,
  mergeChatMessages,
  savePersistedChatState,
} from '../utils/chat'
import { ChatWindow } from './ChatWindow'
import { UserSidebar } from './UserSidebar'
import './chat.css'

const ROOM_ECHO_TTL_MS = 15000

interface PendingRoomEcho {
  roomId: string
  text: string
  createdAt: number
}

/**
 * Main authenticated chat workspace combining UserSidebar, ChatWindow,
 * and Socket.IO personal room messaging.
 */
export function ChatPage() {
  const navigate = useNavigate()
  const token = useMemo(() => getAuthToken(), [])
  const [currentUser] = useState<AuthUserSummary>(() => readCurrentUser())
  const storageKey = useMemo(
    () => getPersistedChatStorageKey(currentUser),
    [currentUser],
  )
  const [initialPersistedState] = useState(() =>
    loadPersistedChatState(storageKey),
  )
  const [personalRooms, setPersonalRooms] = useState<ChatUser[]>(
    initialPersistedState.personalRooms,
  )
  const [roomMessages, setRoomMessages] = useState<Record<string, ChatMessage[]>>(
    initialPersistedState.roomMessages,
  )
  const [activeRoomId, setActiveRoomId] = useState<string | null>(
    initialPersistedState.activeRoomId,
  )
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    initialPersistedState.selectedUserId,
  )
  const [roomError, setRoomError] = useState<string | null>(null)
  const [joiningRoom, setJoiningRoom] = useState(false)
  const [mobileChatOpen, setMobileChatOpen] = useState(
    Boolean(initialPersistedState.selectedUserId),
  )
  const [sendingMessage, setSendingMessage] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  const selectedUserIdRef = useRef(selectedUserId)
  useEffect(() => {
    selectedUserIdRef.current = selectedUserId
  }, [selectedUserId])

  const activeRoomIdRef = useRef(activeRoomId)
  useEffect(() => {
    activeRoomIdRef.current = activeRoomId
  }, [activeRoomId])

  const personalRoomsRef = useRef(personalRooms)
  useEffect(() => {
    personalRoomsRef.current = personalRooms
  }, [personalRooms])

  const pendingRoomEchoesRef = useRef<PendingRoomEcho[]>([])

  const currentUserRef = useRef(currentUser)
  useEffect(() => {
    currentUserRef.current = currentUser
  }, [currentUser])

  const handleIncomingRoomMessage = useCallback(
    (payload: IncomingRoomMessage) => {
      const trimmedMessage =
        typeof payload.message === 'string' ? payload.message.trim() : ''
      if (!trimmedMessage) return

      const targetRoomId = payload.roomName?.trim() || activeRoomIdRef.current
      if (!targetRoomId) return

      const now = Date.now()
      pendingRoomEchoesRef.current = pendingRoomEchoesRef.current.filter(
        (entry) => now - entry.createdAt < ROOM_ECHO_TTL_MS,
      )

      // roomChatHandler.js emits 'new-msg' back to everyone in the room without userId.
      // Skip our own echoed message since we already rendered it when sending.
      if (payload.userId === undefined) {
        const echoIdx = pendingRoomEchoesRef.current.findIndex(
          (entry) =>
            entry.roomId === targetRoomId && entry.text === trimmedMessage,
        )
        if (echoIdx !== -1) {
          pendingRoomEchoesRef.current.splice(echoIdx, 1)
          return
        }
      }

      const me = currentUserRef.current
      const roomUser = personalRoomsRef.current.find(
        (room) => room.id === targetRoomId,
      )
      const mapped = mapRoomMessageToChatMessage(
        { ...payload, message: trimmedMessage },
        me.id,
        me.fullName,
        roomUser?.emailId,
      )

      setRoomMessages((prev) => ({
        ...prev,
        [targetRoomId]: mergeChatMessages(prev[targetRoomId] ?? [], [mapped]),
      }))

      if (selectedUserIdRef.current !== targetRoomId && !mapped.isOwn) {
        setPersonalRooms((prev) =>
          prev.map((room) =>
            room.id === targetRoomId
              ? { ...room, unreadCount: (room.unreadCount ?? 0) + 1 }
              : room,
          ),
        )
      }
    },
    [],
  )

  const {
    connectionStatus,
    socketError,
    isConnected,
    joinRoom,
    leaveRoom,
    sendRoomMessage,
    disconnect,
  } = useSocketChat({
    token,
    onRoomMessage: handleIncomingRoomMessage,
    onRoomError: setRoomError,
  })

  useEffect(() => {
    savePersistedChatState(storageKey, {
      personalRooms,
      roomMessages,
      activeRoomId,
      selectedUserId,
    })
  }, [storageKey, personalRooms, roomMessages, activeRoomId, selectedUserId])

  const rejoinedConnectionRef = useRef(false)
  useEffect(() => {
    if (!isConnected) {
      rejoinedConnectionRef.current = false
      return
    }

    if (rejoinedConnectionRef.current) return
    rejoinedConnectionRef.current = true

    const roomToRejoin = activeRoomIdRef.current
    if (roomToRejoin) {
      joinRoom(roomToRejoin)
    }
  }, [isConnected, joinRoom])

  const users = useMemo(() => {
    return personalRooms.map((room) => {
      const isJoined =
        room.roomId === activeRoomId && connectionStatus === 'connected'
      return {
        ...room,
        status: isJoined
          ? ('online' as const)
          : room.lastSeen === 'Left room'
            ? ('offline' as const)
            : ('away' as const),
      }
    })
  }, [activeRoomId, connectionStatus, personalRooms])

  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedUserId) ?? null,
    [users, selectedUserId],
  )

  const selectedMessages = selectedUser
    ? (roomMessages[selectedUser.id] ?? [])
    : []

  const handleJoinRoomByEmail = async (emailInput: string): Promise<boolean> => {
    if (joiningRoom) return false

    setRoomError(null)
    const targetEmail = emailInput.trim().toLowerCase()

    if (!isValidEmail(targetEmail)) {
      setRoomError('Please enter a valid user email address.')
      return false
    }

    if (
      currentUser.emailId &&
      isValidEmail(currentUser.emailId) &&
      currentUser.emailId.trim().toLowerCase() === targetEmail
    ) {
      setRoomError('Enter another user email to start a personal room.')
      return false
    }

    if (!isConnected) {
      setRoomError('Socket.IO is not connected yet. Please try again.')
      return false
    }

    setJoiningRoom(true)

    try {
      const verification = await verifyUserByEmailApi(targetEmail, token)
      if (!verification.exists || !verification.user) {
        setRoomError(
          verification.message || 'No user found with that email address.',
        )
        return false
      }

      const verifiedEmail = verification.user.emailId.trim().toLowerCase()
      const roomId = isValidEmail(currentUser.emailId)
        ? createPersonalRoomId(currentUser.emailId, verifiedEmail)
        : verification.roomId ||
          createPersonalRoomId(currentUser.emailId, verifiedEmail)

      if (activeRoomIdRef.current && activeRoomIdRef.current !== roomId) {
        leaveRoom(activeRoomIdRef.current)
      }

      const joined = joinRoom(roomId)
      if (!joined) {
        setRoomError('Unable to join the personal room right now.')
        return false
      }

      activeRoomIdRef.current = roomId
      setActiveRoomId(roomId)

      setPersonalRooms((prev) => {
        const existing = prev.find((item) => item.id === roomId)
        const roomEntry = createPersonalRoomUser(
          verifiedEmail,
          roomId,
          connectionStatus,
          verification.user,
        )
        if (existing) {
          return prev.map((item) =>
            item.id === roomId ? { ...roomEntry, unreadCount: 0 } : item,
          )
        }
        return [roomEntry, ...prev]
      })

      setSelectedUserId(roomId)
      setMobileChatOpen(true)
      return true
    } catch (err) {
      setRoomError(
        err instanceof Error
          ? err.message
          : 'Unable to verify user email right now.',
      )
      return false
    } finally {
      setJoiningRoom(false)
    }
  }

  const handleLeavePersonalRoom = (roomId: string) => {
    leaveRoom(roomId)
    if (activeRoomIdRef.current === roomId) {
      activeRoomIdRef.current = null
      setActiveRoomId(null)
    }

    setPersonalRooms((prev) =>
      prev.map((room) =>
        room.id === roomId
          ? { ...room, status: 'offline', lastSeen: 'Left room' }
          : room,
      ),
    )

    if (selectedUserIdRef.current === roomId) {
      setSelectedUserId(null)
      setMobileChatOpen(false)
    }
  }

  const handleSelectUser = (user: ChatUser) => {
    setRoomError(null)
    setSelectedUserId(user.id)
    setMobileChatOpen(true)

    const roomId = user.roomId ?? user.id
    if (activeRoomIdRef.current && activeRoomIdRef.current !== roomId) {
      leaveRoom(activeRoomIdRef.current)
    }

    if (activeRoomIdRef.current !== roomId && isConnected) {
      joinRoom(roomId)
      activeRoomIdRef.current = roomId
      setActiveRoomId(roomId)
    }

    setPersonalRooms((prev) =>
      prev.map((item) =>
        item.id === user.id
          ? {
              ...item,
              unreadCount: 0,
              lastSeen: isConnected
                ? 'Joined personal room'
                : 'Socket disconnected',
            }
          : item,
      ),
    )
  }

  const handleSendMessage = async (text: string) => {
    if (!selectedUser) return

    setSendError(null)
    setSendingMessage(true)

    try {
      const roomId = selectedUser.roomId ?? selectedUser.id
      const trimmed = text.trim()

      if (!isConnected) {
        throw new Error('Socket is not connected.')
      }

      if (activeRoomIdRef.current !== roomId) {
        joinRoom(roomId)
        activeRoomIdRef.current = roomId
        setActiveRoomId(roomId)
      }

      pendingRoomEchoesRef.current.push({
        roomId,
        text: trimmed,
        createdAt: Date.now(),
      })

      sendRoomMessage(roomId, trimmed)

      const ownMessage = mapRoomMessageToChatMessage(
        {
          userId: currentUser.id ?? 'me',
          fullName: currentUser.fullName,
          roomName: roomId,
          message: trimmed,
          createdAt: new Date().toISOString(),
        },
        currentUser.id ?? 'me',
        currentUser.fullName,
      )

      setRoomMessages((prev) => ({
        ...prev,
        [roomId]: mergeChatMessages(prev[roomId] ?? [], [ownMessage]),
      }))
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : 'Failed to send message.',
      )
    } finally {
      setSendingMessage(false)
    }
  }

  const handleLogout = () => {
    if (activeRoomIdRef.current) {
      leaveRoom(activeRoomIdRef.current)
      activeRoomIdRef.current = null
    }
    disconnect()
    clearAuthSession()
    navigate('/login', { replace: true })
  }

  return (
    <main className="chat-shell-page">
      <div
        className={`chat-shell-card ${
          mobileChatOpen ? 'chat-shell-card--chat-open' : ''
        }`.trim()}
      >
        <UserSidebar
          users={users}
          messagesByUser={roomMessages}
          selectedUserId={selectedUserId}
          currentUser={currentUser}
          connectionStatus={connectionStatus}
          roomError={roomError}
          joiningRoom={joiningRoom}
          onSelectUser={handleSelectUser}
          onJoinRoomByEmail={handleJoinRoomByEmail}
          onClearRoomError={() => setRoomError(null)}
          onLogout={handleLogout}
        />

        <ChatWindow
          key={selectedUser?.id ?? 'empty'}
          selectedUser={selectedUser}
          messages={selectedMessages}
          connectionStatus={connectionStatus}
          sendingMessage={sendingMessage}
          sendError={sendError}
          socketError={socketError}
          onSendMessage={handleSendMessage}
          onLeaveRoom={handleLeavePersonalRoom}
          onDismissSendError={() => setSendError(null)}
          onBack={() => setMobileChatOpen(false)}
        />
      </div>
    </main>
  )
}
