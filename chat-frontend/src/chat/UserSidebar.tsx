import { useMemo, useState } from 'react'
import type { AuthUserSummary, ChatMessage, ChatUser } from '../types/chat'
import { getUserInitials } from './chatData'
import { CMButton } from '../components/commonComponents/CMButton'
import { CMText } from '../components/commonComponents/CMText'
import { ChatMateLogoIcon, LogOutIcon, SearchIcon } from '../components/Icons'
import './chat.css'

export interface UserSidebarProps {
  users: ChatUser[]
  messagesByUser: Record<string, ChatMessage[]>
  selectedUserId: string | null
  currentUser: AuthUserSummary
  onSelectUser: (user: ChatUser) => void
  onLogout: () => void
}

/**
 * Sidebar displaying available chat users, latest message previews, and search.
 */
export function UserSidebar({
  users,
  messagesByUser,
  selectedUserId,
  currentUser,
  onSelectUser,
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
        (user.role?.toLowerCase().includes(query) ?? false),
    )
  }, [searchQuery, users])

  return (
    <aside className="user-sidebar" aria-label="Chat users">
      <div className="user-sidebar__top">
        <div className="user-sidebar__brand">
          <ChatMateLogoIcon width={28} height={28} className="brand-logo" />
          <CMText as="span" variant="h3" weight="bold">
            ChatMate
          </CMText>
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

      <div className="user-sidebar__search">
        <label className="user-sidebar__search-box">
          <SearchIcon width={16} height={16} />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search people..."
            aria-label="Search people"
            className="user-sidebar__search-input"
          />
        </label>
      </div>

      <div className="user-sidebar__section-label">
        <CMText variant="caption" weight="semibold" color="secondary">
          DIRECT MESSAGES
        </CMText>
        <CMText variant="caption" color="secondary">
          {filteredUsers.length}
        </CMText>
      </div>

      <div className="user-sidebar__list" role="list">
        {filteredUsers.length === 0 ? (
          <div className="user-sidebar__empty">
            <CMText variant="body" color="secondary" align="center">
              No matching users found.
            </CMText>
          </div>
        ) : (
          filteredUsers.map((user) => {
            const isActive = user.id === selectedUserId
            const thread = messagesByUser[user.id] ?? []
            const lastMessage = thread[thread.length - 1]
            const unreadCount = user.unreadCount ?? 0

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
                  <div className="user-sidebar__avatar" aria-hidden="true">
                    {getUserInitials(user.fullName)}
                  </div>
                  <span
                    className={`user-sidebar__status-dot user-sidebar__status-dot--${user.status}`}
                  />
                </div>

                <div className="user-sidebar__item-body">
                  <div className="user-sidebar__item-row">
                    <CMText variant="label" weight="semibold" truncate>
                      {user.fullName}
                    </CMText>
                    {lastMessage ? (
                      <CMText variant="caption" color="secondary">
                        {lastMessage.timestamp}
                      </CMText>
                    ) : null}
                  </div>

                  <div className="user-sidebar__item-row">
                    <CMText variant="caption" color="secondary" truncate>
                      {lastMessage
                        ? `${lastMessage.isOwn ? 'You: ' : ''}${lastMessage.text}`
                        : user.role || user.emailId}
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
