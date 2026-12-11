import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AuthUserSummary, ChatMessage, ChatUser } from '../types/chat'
import { INITIAL_CHAT_USERS, INITIAL_MESSAGES_BY_USER } from './chatData'
import { ChatWindow } from './ChatWindow'
import { UserSidebar } from './UserSidebar'
import './chat.css'

function readCurrentUser(): AuthUserSummary {
  try {
    const raw = localStorage.getItem('user')
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AuthUserSummary>
      if (parsed.fullName || parsed.emailId) {
        return {
          id: parsed.id,
          fullName: parsed.fullName || parsed.emailId || 'ChatMate User',
          emailId: parsed.emailId || 'Signed in',
        }
      }
    }
  } catch {
    // Ignore malformed localStorage entries and fall back to default display.
  }

  return {
    fullName: 'ChatMate User',
    emailId: 'Signed in',
  }
}

function formatCurrentTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}

/**
 * Main authenticated chat workspace combining UserSidebar and ChatWindow.
 */
export function ChatPage() {
  const navigate = useNavigate()
  const [users, setUsers] = useState<ChatUser[]>(INITIAL_CHAT_USERS)
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    INITIAL_CHAT_USERS[0]?.id ?? null,
  )
  const [mobileChatOpen, setMobileChatOpen] = useState(false)
  const [messagesByUser, setMessagesByUser] = useState<
    Record<string, ChatMessage[]>
  >(INITIAL_MESSAGES_BY_USER)
  const currentUser = useMemo(() => readCurrentUser(), [])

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
    setUsers((prev) =>
      prev.map((item) =>
        item.id === user.id ? { ...item, unreadCount: 0 } : item,
      ),
    )
  }

  const handleSendMessage = (text: string) => {
    if (!selectedUser) return

    const newMessage: ChatMessage = {
      id: `m-${Date.now()}`,
      senderId: String(currentUser.id ?? 'me'),
      text,
      timestamp: formatCurrentTime(),
      isOwn: true,
    }

    setMessagesByUser((prev) => ({
      ...prev,
      [selectedUser.id]: [...(prev[selectedUser.id] ?? []), newMessage],
    }))
  }

  const handleLogout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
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
          onSelectUser={handleSelectUser}
          onLogout={handleLogout}
        />

        <ChatWindow
          key={selectedUser?.id ?? 'empty'}
          selectedUser={selectedUser}
          messages={selectedMessages}
          onSendMessage={handleSendMessage}
          onBack={() => setMobileChatOpen(false)}
        />
      </div>
    </main>
  )
}
