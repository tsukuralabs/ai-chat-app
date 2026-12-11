import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMessages } from '../customHooks/useMessages'
import { useSocketChat } from '../customHooks/useSocketChat'
import type {
  AuthUserSummary,
  BackendMessage,
  ChatMessage,
  ChatUser,
} from '../types/chat'
import {
  clearAuthSession,
  getAuthToken,
  readCurrentUser,
  updateStoredUser,
} from '../utils/auth'
import {
  GLOBAL_ROOM_ID,
  createGlobalRoomUser,
  mapBackendMessageToChatMessage,
  mergeChatMessages,
} from './chatData'
import { ChatWindow } from './ChatWindow'
import { UserSidebar } from './UserSidebar'
import './chat.css'

const HISTORY_PAGE_SIZE = 50

/**
 * Main authenticated chat workspace combining UserSidebar, ChatWindow,
 * backend REST APIs, and Socket.IO real-time messaging.
 */
export function ChatPage() {
  const navigate = useNavigate()
  const token = useMemo(() => getAuthToken(), [])
  const [currentUser, setCurrentUser] = useState<AuthUserSummary>(() =>
    readCurrentUser(),
  )
  const [globalMessages, setGlobalMessages] = useState<ChatMessage[]>([])
  const [participants, setParticipants] = useState<ChatUser[]>([])
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    GLOBAL_ROOM_ID,
  )
  const [roomUnreadCount, setRoomUnreadCount] = useState(0)
  const [mobileChatOpen, setMobileChatOpen] = useState(false)
  const [sendingMessage, setSendingMessage] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [historyPage, setHistoryPage] = useState(1)
  const [hasMoreHistory, setHasMoreHistory] = useState(false)

  const selectedUserIdRef = useRef(selectedUserId)
  useEffect(() => {
    selectedUserIdRef.current = selectedUserId
  }, [selectedUserId])

  const currentUserRef = useRef(currentUser)
  useEffect(() => {
    currentUserRef.current = currentUser
  }, [currentUser])

  const {
    loadingHistory,
    historyError,
    historyErrorStatus,
    verifyHealth,
    getMessages,
    sendMessageRest,
  } = useMessages()

  const syncParticipantsFromMessages = useCallback(
    (incomingBackendMessages: BackendMessage[]) => {
      const meId = currentUserRef.current.id

      // If /login didn't return user.fullName, hydrate it once our own message arrives.
      for (const msg of incomingBackendMessages) {
        if (
          meId !== undefined &&
          String(msg.userId) === String(meId) &&
          msg.User?.fullName &&
          currentUserRef.current.fullName !== msg.User.fullName
        ) {
          updateStoredUser({
            id: msg.User.id,
            fullName: msg.User.fullName,
          })
          setCurrentUser((prev) => ({
            ...prev,
            id: msg.User?.id ?? prev.id,
            fullName: msg.User?.fullName || prev.fullName,
          }))
        }
      }

      setParticipants((prev) => {
        const byId = new Map(prev.map((u) => [u.id, u]))
        let changed = false

        for (const msg of incomingBackendMessages) {
          const user = msg.User
          if (!user) continue
          if (meId !== undefined && String(user.id) === String(meId)) continue

          const userIdStr = String(user.id)
          const existing = byId.get(userIdStr)
          if (!existing || existing.fullName !== user.fullName) {
            byId.set(userIdStr, {
              id: userIdStr,
              fullName: user.fullName,
              emailId: existing?.emailId || 'Active in ChatMate',
              role: 'Participant',
              photoUrl: user.photoUrl ?? null,
              status: 'online',
              lastSeen: 'Active in room',
              unreadCount: existing?.unreadCount ?? 0,
            })
            changed = true
          }
        }

        return changed ? Array.from(byId.values()) : prev
      })
    },
    [],
  )

  const handleIncomingSocketMessage = useCallback(
    (payload: BackendMessage) => {
      const me = currentUserRef.current
      const mapped = mapBackendMessageToChatMessage(
        payload,
        me.id,
        me.fullName,
      )

      setGlobalMessages((prev) => mergeChatMessages(prev, [mapped]))
      syncParticipantsFromMessages([payload])

      if (selectedUserIdRef.current !== GLOBAL_ROOM_ID && !mapped.isOwn) {
        setRoomUnreadCount((prev) => prev + 1)
      }
    },
    [syncParticipantsFromMessages],
  )

  const {
    connectionStatus,
    socketError,
    isConnected,
    sendMessage: sendSocketMessage,
    disconnect,
  } = useSocketChat({
    token,
    onNewMessage: handleIncomingSocketMessage,
  })

  const loadMessagesPage = useCallback(
    async (page: number) => {
      const data = await getMessages({
        page,
        limit: HISTORY_PAGE_SIZE,
        token,
      })

      if (!data) return

      const me = currentUserRef.current
      const mapped = data.map((msg) =>
        mapBackendMessageToChatMessage(msg, me.id, me.fullName),
      )

      setGlobalMessages((prev) => mergeChatMessages(prev, mapped))
      syncParticipantsFromMessages(data)
      setHistoryPage(page)
      setHasMoreHistory(data.length >= HISTORY_PAGE_SIZE)
    },
    [getMessages, syncParticipantsFromMessages, token],
  )

  useEffect(() => {
    void verifyHealth()
    void loadMessagesPage(1)
  }, [loadMessagesPage, verifyHealth])

  const users = useMemo(() => {
    const globalRoom: ChatUser = {
      ...createGlobalRoomUser(connectionStatus),
      unreadCount: roomUnreadCount,
    }
    return [globalRoom, ...participants]
  }, [connectionStatus, participants, roomUnreadCount])

  const messagesByUser = useMemo(() => {
    const map: Record<string, ChatMessage[]> = {
      [GLOBAL_ROOM_ID]: globalMessages,
    }

    for (const participant of participants) {
      map[participant.id] = globalMessages.filter(
        (msg) => msg.senderId === participant.id,
      )
    }

    return map
  }, [globalMessages, participants])

  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedUserId) ?? null,
    [users, selectedUserId],
  )

  const selectedMessages = selectedUser
    ? (messagesByUser[selectedUser.id] ?? [])
    : []

  const handleSelectUser = (user: ChatUser) => {
    setSelectedUserId(user.id)
    setMobileChatOpen(true)

    if (user.id === GLOBAL_ROOM_ID) {
      setRoomUnreadCount(0)
    } else {
      setParticipants((prev) =>
        prev.map((item) =>
          item.id === user.id ? { ...item, unreadCount: 0 } : item,
        ),
      )
    }
  }

  const handleSendMessage = async (text: string) => {
    setSendError(null)
    setSendingMessage(true)

    try {
      if (isConnected) {
        const sent = await sendSocketMessage(text)
        const mapped = mapBackendMessageToChatMessage(
          sent,
          currentUser.id,
          currentUser.fullName,
        )
        setGlobalMessages((prev) => mergeChatMessages(prev, [mapped]))
      } else {
        const res = await sendMessageRest(text, token)
        if (res.data) {
          const mapped = mapBackendMessageToChatMessage(
            {
              ...res.data,
              User: {
                id: Number(currentUser.id ?? res.data.userId),
                fullName: currentUser.fullName,
              },
            },
            currentUser.id,
            currentUser.fullName,
          )
          setGlobalMessages((prev) => mergeChatMessages(prev, [mapped]))
        }
      }
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : 'Failed to send message.',
      )
    } finally {
      setSendingMessage(false)
    }
  }

  const handleLogout = () => {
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
          messagesByUser={messagesByUser}
          selectedUserId={selectedUserId}
          currentUser={currentUser}
          connectionStatus={connectionStatus}
          onSelectUser={handleSelectUser}
          onLogout={handleLogout}
        />

        <ChatWindow
          key={selectedUser?.id ?? 'empty'}
          selectedUser={selectedUser}
          messages={selectedMessages}
          connectionStatus={connectionStatus}
          loadingHistory={loadingHistory}
          sendingMessage={sendingMessage}
          historyError={historyError}
          historyErrorStatus={historyErrorStatus}
          sendError={sendError}
          socketError={socketError}
          hasMoreHistory={hasMoreHistory}
          onSendMessage={handleSendMessage}
          onRetryHistory={() => void loadMessagesPage(1)}
          onLoadOlderHistory={() => void loadMessagesPage(historyPage + 1)}
          onDismissSendError={() => setSendError(null)}
          onBack={() => setMobileChatOpen(false)}
        />
      </div>
    </main>
  )
}
