import type { ChatUser, UserPresenceStatus } from '../../types/chat'
import { getUserInitials } from '../../utils/chat'
import {
  ArrowLeftIcon,
  InfoIcon,
  PhoneIcon,
  UsersIcon,
  VideoIcon,
} from '../Icons'
import { CMButton } from './CMButton'
import { CMText } from './CMText'
import './chatWindowHeader.css'

export interface ChatWindowHeaderProps {
  user: ChatUser
  onBack?: () => void
  onToggleInfo?: () => void
  isInfoOpen?: boolean
}

const STATUS_LABEL_MAP: Record<UserPresenceStatus, string> = {
  online: 'Active now',
  away: 'Away',
  offline: 'Offline',
}

/**
 * Header for the active chat window displaying the selected user and quick actions.
 */
export function ChatWindowHeader({
  user,
  onBack,
  onToggleInfo,
  isInfoOpen = false,
}: ChatWindowHeaderProps) {
  const statusText = user.lastSeen || STATUS_LABEL_MAP[user.status]
  const statusColor = user.status === 'online' ? 'success' : 'secondary'

  return (
    <header className="cm-chat-header">
      <div className="cm-chat-header__identity">
        {onBack ? (
          <CMButton
            variant="ghost"
            size="sm"
            className="cm-chat-header__back-btn"
            onClick={onBack}
            aria-label="Back to conversations"
            leftIcon={<ArrowLeftIcon width={18} height={18} />}
          />
        ) : null}

        <div className="cm-chat-header__avatar-wrap">
          <div className="cm-chat-header__avatar" aria-hidden="true">
            {user.isGroup ? (
              <UsersIcon width={18} height={18} />
            ) : (
              getUserInitials(user.fullName)
            )}
          </div>
          <span
            className={`cm-chat-header__status-dot cm-chat-header__status-dot--${user.status}`}
            title={STATUS_LABEL_MAP[user.status]}
          />
        </div>

        <div className="cm-chat-header__meta">
          <CMText as="h2" variant="h3" weight="semibold" truncate>
            {user.fullName}
          </CMText>
          <CMText variant="caption" color={statusColor} truncate>
            {user.role ? `${statusText} · ${user.role}` : statusText}
          </CMText>
        </div>
      </div>

      <div className="cm-chat-header__actions">
        <CMButton
          variant="ghost"
          size="sm"
          className="cm-chat-header__action-btn"
          aria-label={`Voice call ${user.fullName}`}
          title={`Voice call ${user.fullName}`}
          leftIcon={<PhoneIcon width={18} height={18} />}
        />
        <CMButton
          variant="ghost"
          size="sm"
          className="cm-chat-header__action-btn"
          aria-label={`Video call ${user.fullName}`}
          title={`Video call ${user.fullName}`}
          leftIcon={<VideoIcon width={18} height={18} />}
        />
        {onToggleInfo ? (
          <CMButton
            variant="ghost"
            size="sm"
            className={`cm-chat-header__action-btn ${
              isInfoOpen ? 'cm-chat-header__action-btn--active' : ''
            }`.trim()}
            onClick={onToggleInfo}
            aria-label={`Toggle details for ${user.fullName}`}
            aria-pressed={isInfoOpen}
            title="Conversation details"
            leftIcon={<InfoIcon width={18} height={18} />}
          />
        ) : null}
      </div>
    </header>
  )
}
