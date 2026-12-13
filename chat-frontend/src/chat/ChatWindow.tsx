import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type {
  ChatMessage,
  ChatUser,
  SocketConnectionStatus,
} from '../types/chat'
import { CMButton } from '../components/commonComponents/CMButton'
import { CMText } from '../components/commonComponents/CMText'
import { ChatWindowHeader } from '../components/commonComponents/chatWindowHeader'
import { ChatIllustration, SendIcon, UsersIcon } from '../components/Icons'
import { GroupDetailsPanel } from './GroupDetailsPanel'
import './chat.css'

export interface ChatWindowProps {
  selectedUser: ChatUser | null
  messages: ChatMessage[]
  currentUserId?: number | string
  connectionStatus: SocketConnectionStatus
  sendingMessage?: boolean
  loadingMessages?: boolean
  hasMoreMessages?: boolean
  sendError?: string | null
  socketError?: string | null
  groupDetailsLoading?: boolean
  addingGroupMember?: boolean
  removingGroupMemberId?: number | null
  leavingGroup?: boolean
  deletingGroup?: boolean
  groupActionError?: string | null
  onClearGroupActionError?: () => void
  onSendMessage: (text: string) => Promise<void> | void
  onLoadOlderMessages?: () => Promise<void> | void
  onLeaveRoom?: (roomId: string) => void
  onRefreshGroup?: (groupId: number) => void
  onAddGroupMember?: (groupId: number, emailId: string) => Promise<boolean>
  onRemoveGroupMember?: (groupId: number, userId: number) => Promise<boolean>
  onLeaveGroup?: (groupId: number) => Promise<boolean>
  onDeleteGroup?: (groupId: number) => Promise<boolean>
  onDismissSendError?: () => void
  onBack?: () => void
}

/**
 * Chat conversation view for the selected personal room,
 * including header, message thread, status banners, and message composer.
 */
export function ChatWindow({
  selectedUser,
  messages,
  currentUserId,
  connectionStatus,
  sendingMessage = false,
  loadingMessages = false,
  hasMoreMessages = false,
  sendError = null,
  socketError = null,
  groupDetailsLoading = false,
  addingGroupMember = false,
  removingGroupMemberId = null,
  leavingGroup = false,
  deletingGroup = false,
  groupActionError = null,
  onClearGroupActionError,
  onSendMessage,
  onLoadOlderMessages,
  onLeaveRoom,
  onRefreshGroup,
  onAddGroupMember,
  onRemoveGroupMember,
  onLeaveGroup,
  onDeleteGroup,
  onDismissSendError,
  onBack,
}: ChatWindowProps) {
  const [draft, setDraft] = useState('')
  const [isInfoOpen, setIsInfoOpen] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, selectedUser?.id])

  if (!selectedUser) {
    return (
      <section className="chat-window chat-window--empty" aria-label="Chat window">
        <div className="chat-window__empty-card">
          <ChatIllustration className="chat-window__empty-illustration" />
          <CMText as="h2" variant="h2" align="center">
            Start a conversation
          </CMText>
          <CMText variant="subtitle" align="center">
            Enter a user email in the sidebar for a personal room, or create a
            group chat.
          </CMText>
        </div>
      </section>
    )
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed || sendingMessage) return

    setDraft('')
    await onSendMessage(trimmed)
  }

  const roomId = selectedUser.roomId ?? selectedUser.id

  return (
    <section
      className="chat-window"
      aria-label={`Chat with ${selectedUser.fullName}`}
    >
      <ChatWindowHeader
        user={selectedUser}
        onBack={onBack}
        isInfoOpen={isInfoOpen}
        onToggleInfo={() => setIsInfoOpen((prev) => !prev)}
      />

      {isInfoOpen ? (
        selectedUser.isGroup ? (
          <GroupDetailsPanel
            group={selectedUser}
            currentUserId={currentUserId}
            connectionStatus={connectionStatus}
            loadingDetails={groupDetailsLoading}
            addingMember={addingGroupMember}
            removingMemberId={removingGroupMemberId}
            leavingGroup={leavingGroup}
            deletingGroup={deletingGroup}
            actionError={groupActionError}
            onClearActionError={onClearGroupActionError}
            onRefreshGroup={onRefreshGroup}
            onAddMember={onAddGroupMember}
            onRemoveMember={onRemoveGroupMember}
            onLeaveGroup={onLeaveGroup}
            onDeleteGroup={onDeleteGroup}
          />
        ) : (
          <div className="chat-window__info-banner">
            <CMText variant="caption" color="primary" weight="semibold">
              {selectedUser.emailId}
            </CMText>
            <CMText variant="caption" color="secondary">
              Room ID: {roomId}
            </CMText>
            <CMText variant="caption" color="secondary">
              Socket: {connectionStatus}
            </CMText>
            {selectedUser.role ? (
              <CMText variant="caption" color="secondary">
                {selectedUser.role}
              </CMText>
            ) : null}
          </div>
        )
      ) : null}

      {socketError ? (
        <div
          className="chat-window__status-banner chat-window__status-banner--error"
          role="alert"
        >
          <CMText variant="caption" color="danger">
            Socket error: {socketError}
          </CMText>
        </div>
      ) : null}

      {sendError ? (
        <div
          className="chat-window__status-banner chat-window__status-banner--error"
          role="alert"
        >
          <CMText variant="caption" color="danger">
            {sendError}
          </CMText>
          {onDismissSendError ? (
            <CMButton variant="ghost" size="sm" onClick={onDismissSendError}>
              Dismiss
            </CMButton>
          ) : null}
        </div>
      ) : null}

      <div className="chat-window__messages">
        <div className="chat-window__thread-toolbar">
          <div className="chat-window__date-pill">
            <CMText variant="caption" color="secondary" weight="medium">
              {selectedUser.isGroup
                ? `Group #${selectedUser.groupId ?? ''} · ${
                    selectedUser.members
                      ? `${selectedUser.members.length} ${
                          selectedUser.members.length === 1 ? 'member' : 'members'
                        }`
                      : roomId
                  }`
                : `Personal room · ${roomId}`}
            </CMText>
          </div>

          {selectedUser.isGroup ? (
            <CMButton
              variant="ghost"
              size="sm"
              leftIcon={<UsersIcon width={14} height={14} />}
              onClick={() => setIsInfoOpen((prev) => !prev)}
            >
              {isInfoOpen ? 'Hide Members' : 'Members'}
            </CMButton>
          ) : onLeaveRoom ? (
            <CMButton
              variant="ghost"
              size="sm"
              onClick={() => onLeaveRoom(roomId)}
            >
              Leave room
            </CMButton>
          ) : null}
        </div>

        {selectedUser.isGroup && hasMoreMessages && onLoadOlderMessages ? (
          <div className="chat-window__load-more">
            <CMButton
              type="button"
              variant="ghost"
              size="sm"
              loading={loadingMessages}
              loadingText="Loading..."
              onClick={() => void onLoadOlderMessages()}
            >
              Load older messages
            </CMButton>
          </div>
        ) : null}

        {loadingMessages && messages.length === 0 ? (
          <CMText variant="body" color="secondary" align="center">
            Loading messages...
          </CMText>
        ) : messages.length === 0 ? (
          <CMText variant="body" color="secondary" align="center">
            {selectedUser.isGroup
              ? 'No messages in this group yet. Send a message to start the conversation!'
              : 'No messages in this personal room yet. Send a message to start chatting!'}
          </CMText>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={`chat-message-row ${
                message.isOwn
                  ? 'chat-message-row--outgoing'
                  : 'chat-message-row--incoming'
              }`}
            >
              {!message.isOwn && message.senderName ? (
                <CMText
                  as="span"
                  variant="caption"
                  color="secondary"
                  weight="semibold"
                  className="chat-message-row__sender"
                >
                  {message.senderName}
                </CMText>
              ) : null}

              <div
                className={`chat-message-bubble ${
                  message.isOwn
                    ? 'chat-message-bubble--outgoing'
                    : 'chat-message-bubble--incoming'
                }`}
              >
                <CMText
                  variant="body"
                  color={message.isOwn ? 'inverse' : 'default'}
                >
                  {message.text}
                </CMText>
                <CMText
                  as="span"
                  variant="caption"
                  color={message.isOwn ? 'inverse' : 'secondary'}
                  className="chat-message-bubble__time"
                >
                  {message.timestamp}
                </CMText>
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      <form className="chat-window__composer" onSubmit={handleSubmit}>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            selectedUser.isGroup
              ? `Message ${selectedUser.fullName}...`
              : `Message ${selectedUser.emailId}...`
          }
          aria-label={`Message ${selectedUser.fullName}`}
          className="chat-window__input"
        />
        <CMButton
          type="submit"
          variant="primary"
          size="md"
          loading={sendingMessage}
          loadingText="Sending..."
          disabled={!draft.trim()}
          rightIcon={<SendIcon width={16} height={16} />}
        >
          Send
        </CMButton>
      </form>
    </section>
  )
}
