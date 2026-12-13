import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type {
  AuthUserSummary,
  ChatMessage,
  ChatUser,
  SocketConnectionStatus,
} from '../types/chat'
import {
  formatMessagePreview,
  getUserInitials,
  isValidEmail,
} from '../utils/chat'
import { CMButton } from '../components/commonComponents/CMButton'
import { CMText } from '../components/commonComponents/CMText'
import {
  ChatMateLogoIcon,
  LogOutIcon,
  PlusIcon,
  SearchIcon,
  UsersIcon,
} from '../components/Icons'
import './chat.css'

export interface UserSidebarProps {
  users: ChatUser[]
  messagesByUser: Record<string, ChatMessage[]>
  selectedUserId: string | null
  currentUser: AuthUserSummary
  connectionStatus: SocketConnectionStatus
  roomError?: string | null
  joiningRoom?: boolean
  onSelectUser: (user: ChatUser) => void
  onJoinRoomByEmail: (email: string) => Promise<boolean> | boolean
  onOpenGroupById?: (groupId: number) => Promise<boolean>
  onOpenCreateGroup?: () => void
  onClearRoomError?: () => void
  onLogout: () => void
}

const SOCKET_STATUS_LABEL: Record<SocketConnectionStatus, string> = {
  connected: 'Live',
  connecting: 'Connecting',
  disconnected: 'Offline',
  error: 'Error',
}

/**
 * Sidebar displaying the live ChatMate room, active participants, and search.
 */
export function UserSidebar({
  users,
  messagesByUser,
  selectedUserId,
  currentUser,
  connectionStatus,
  roomError = null,
  joiningRoom = false,
  onSelectUser,
  onJoinRoomByEmail,
  onOpenGroupById,
  onOpenCreateGroup,
  onClearRoomError,
  onLogout,
}: UserSidebarProps) {
  const [searchQuery, setSearchQuery] = useState('')

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return users

    return users.filter(
      (user) =>
        user.fullName.toLowerCase().includes(query) ||
        user.emailId.toLowerCase().includes(query) ||
        (user.roomId?.toLowerCase().includes(query) ?? false) ||
        (user.role?.toLowerCase().includes(query) ?? false),
    )
  }, [searchQuery, users])

  const trimmedQuery = searchQuery.trim()
  const canJoinEmail = isValidEmail(trimmedQuery)
  const parsedGroupQueryId = useMemo(() => {
    const match = trimmedQuery.toLowerCase().match(/^group:(\d+)$/)
    if (!match) return null
    const id = Number(match[1])
    return Number.isInteger(id) && id > 0 ? id : null
  }, [trimmedQuery])

  const handleJoinRoom = async () => {
    if (!trimmedQuery || joiningRoom) return

    if (parsedGroupQueryId && onOpenGroupById) {
      const opened = await onOpenGroupById(parsedGroupQueryId)
      if (opened) {
        setSearchQuery('')
      }
      return
    }

    const joined = await onJoinRoomByEmail(trimmedQuery)
    if (joined) {
      setSearchQuery('')
    }
  }

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void handleJoinRoom()
  }

  return (
    <aside className="user-sidebar" aria-label="Chat users">
      <div className="user-sidebar__top">
        <div className="user-sidebar__brand">
          <ChatMateLogoIcon width={28} height={28} className="brand-logo" />
          <CMText as="span" variant="h3" weight="bold">
            ChatMate
          </CMText>
          <span
            className={`user-sidebar__conn-pill user-sidebar__conn-pill--${connectionStatus}`}
            title={`Socket status: ${SOCKET_STATUS_LABEL[connectionStatus]}`}
          >
            {SOCKET_STATUS_LABEL[connectionStatus]}
          </span>
        </div>

        <CMButton
          variant="ghost"
          size="sm"
          onClick={onLogout}
          aria-label="Log out"
          leftIcon={<LogOutIcon width={16} height={16} />}
        >
          Logout
        </CMButton>
      </div>

      <form className="user-sidebar__search" onSubmit={handleSearchSubmit}>
        <div className="user-sidebar__search-row">
          <label className="user-sidebar__search-box">
            <SearchIcon width={16} height={16} />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                if (roomError) {
                  onClearRoomError?.()
                }
              }}
              placeholder="Enter user email to join room..."
              aria-label="Search conversations or enter user email"
              className="user-sidebar__search-input"
            />
          </label>
          <CMButton
            type="submit"
            variant="primary"
            size="sm"
            disabled={!trimmedQuery || joiningRoom}
            className="user-sidebar__join-btn"
          >
            {joiningRoom ? 'Joining...' : 'Join'}
          </CMButton>
        </div>
        {roomError ? (
          <CMText
            variant="caption"
            color="danger"
            role="alert"
            className="user-sidebar__search-error"
          >
            {roomError}
          </CMText>
        ) : null}
      </form>

      <div className="user-sidebar__section-label">
        <div className="user-sidebar__section-title">
          <CMText variant="caption" weight="semibold" color="secondary">
            CONVERSATIONS
          </CMText>
          <CMText variant="caption" color="secondary">
            ({filteredUsers.length})
          </CMText>
        </div>

        {onOpenCreateGroup ? (
          <CMButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenCreateGroup}
            leftIcon={<PlusIcon width={14} height={14} />}
            className="user-sidebar__new-group-btn"
          >
            New Group
          </CMButton>
        ) : null}
      </div>

      <div className="user-sidebar__list" role="list">
        {filteredUsers.length === 0 ? (
          <div className="user-sidebar__empty">
            {canJoinEmail ? (
              <div className="user-sidebar__empty-action">
                <CMText variant="body" color="secondary" align="center">
                  Start a personal room with {trimmedQuery.toLowerCase()}
                </CMText>
                <CMButton
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={joiningRoom}
                  onClick={() => void handleJoinRoom()}
                >
                  {joiningRoom ? 'Joining...' : 'Join personal room'}
                </CMButton>
              </div>
            ) : parsedGroupQueryId ? (
              <div className="user-sidebar__empty-action">
                <CMText variant="body" color="secondary" align="center">
                  Open Group #{parsedGroupQueryId}
                </CMText>
                <CMButton
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={joiningRoom}
                  onClick={() => void handleJoinRoom()}
                >
                  {joiningRoom ? 'Opening...' : 'Open group'}
                </CMButton>
              </div>
            ) : (
              <CMText variant="body" color="secondary" align="center">
                {trimmedQuery
                  ? 'No matching conversations found. Enter a valid email or group:<id> above.'
                  : 'No conversations yet. Enter a user email above or create a group.'}
              </CMText>
            )}
          </div>
        ) : (
          filteredUsers.map((user) => {
            const isActive = user.id === selectedUserId
            const thread = messagesByUser[user.id] ?? []
            const lastMessage = thread[thread.length - 1]
            const unreadCount = user.unreadCount ?? 0

            const previewText = lastMessage
              ? `${
                  lastMessage.isOwn
                    ? 'You: '
                    : user.isRoom && lastMessage.senderName
                      ? `${lastMessage.senderName}: `
                      : ''
                }${formatMessagePreview(lastMessage.text, lastMessage)}`
              : user.lastSeen || user.role || user.emailId

            return (
              <button
                key={user.id}
                type="button"
                role="listitem"
                onClick={() => onSelectUser(user)}
                className={`user-sidebar__item ${
                  isActive ? 'user-sidebar__item--active' : ''
                }`.trim()}
                aria-current={isActive ? 'true' : undefined}
              >
                <div className="user-sidebar__avatar-wrap">
                  <div
                    className={`user-sidebar__avatar ${
                      user.isGroup ? 'user-sidebar__avatar--group' : ''
                    }`.trim()}
                    aria-hidden="true"
                  >
                    {user.isGroup ? (
                      <UsersIcon width={18} height={18} />
                    ) : (
                      getUserInitials(user.fullName)
                    )}
                  </div>
                  <span
                    className={`user-sidebar__status-dot user-sidebar__status-dot--${user.status}`}
                  />
                </div>

                <div className="user-sidebar__item-body">
                  <div className="user-sidebar__item-row">
                    <div className="user-sidebar__item-name">
                      <CMText variant="label" weight="semibold" truncate>
                        {user.fullName}
                      </CMText>
                      {user.isGroup ? (
                        <span className="user-sidebar__group-badge">Group</span>
                      ) : null}
                    </div>
                    {lastMessage ? (
                      <CMText variant="caption" color="secondary">
                        {lastMessage.timestamp}
                      </CMText>
                    ) : null}
                  </div>

                  <div className="user-sidebar__item-row">
                    <CMText variant="caption" color="secondary" truncate>
                      {previewText}
                    </CMText>
                    {unreadCount > 0 ? (
                      <span className="user-sidebar__unread">{unreadCount}</span>
                    ) : null}
                  </div>
                </div>
              </button>
            )
          })
        )}
      </div>

      <div className="user-sidebar__footer">
        <div className="user-sidebar__me-avatar" aria-hidden="true">
          {getUserInitials(currentUser.fullName)}
        </div>
        <div className="user-sidebar__me-meta">
          <CMText variant="label" weight="semibold" truncate>
            {currentUser.fullName}
          </CMText>
          <CMText variant="caption" color="secondary" truncate>
            {currentUser.emailId}
          </CMText>
        </div>
      </div>
    </aside>
  )
}
