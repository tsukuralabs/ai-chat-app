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
import { ChatIllustration, SendIcon } from '../components/Icons'
import './chat.css'

export interface ChatWindowProps {
  selectedUser: ChatUser | null
  messages: ChatMessage[]
  connectionStatus: SocketConnectionStatus
  loadingHistory?: boolean
  sendingMessage?: boolean
  historyError?: string | null
  historyErrorStatus?: number | null
  sendError?: string | null
  socketError?: string | null
  hasMoreHistory?: boolean
  onSendMessage: (text: string) => Promise<void> | void
  onRetryHistory?: () => void
  onLoadOlderHistory?: () => void
  onDismissSendError?: () => void
  onBack?: () => void
}

/**
 * Chat conversation view specific to the selected user or live room,
 * including header, message thread, status banners, and message composer.
 */
export function ChatWindow({
  selectedUser,
  messages,
  connectionStatus,
  loadingHistory = false,
  sendingMessage = false,
  historyError = null,
  historyErrorStatus = null,
  sendError = null,
  socketError = null,
  hasMoreHistory = false,
  onSendMessage,
  onRetryHistory,
  onLoadOlderHistory,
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
            Select a conversation
          </CMText>
          <CMText variant="subtitle" align="center">
            Choose a room or participant from the sidebar to open the chat.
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

  const showHistoryNotice = Boolean(historyError)
  const historyNoticeText =
    historyErrorStatus === 401
      ? 'Message history API (/getMessage) returned 401 Unauthorized. Live Socket.IO messages are still active.'
      : historyError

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
        <div className="chat-window__info-banner">
          <CMText variant="caption" color="primary" weight="semibold">
            {selectedUser.emailId}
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
      ) : null}

      {socketError ? (
        <div className="chat-window__status-banner chat-window__status-banner--error" role="alert">
          <CMText variant="caption" color="danger">
            Socket error: {socketError}
          </CMText>
        </div>
      ) : null}

      {showHistoryNotice ? (
        <div className="chat-window__status-banner" role="status">
          <CMText variant="caption" color="secondary">
            {historyNoticeText}
          </CMText>
          {onRetryHistory ? (
            <CMButton variant="ghost" size="sm" onClick={onRetryHistory}>
              Retry
            </CMButton>
          ) : null}
        </div>
      ) : null}

      {sendError ? (
        <div className="chat-window__status-banner chat-window__status-banner--error" role="alert">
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
              {selectedUser.isRoom
                ? 'Live Socket.IO room'
                : `Messages from ${selectedUser.fullName}`}
            </CMText>
          </div>

          {selectedUser.isRoom && hasMoreHistory && onLoadOlderHistory ? (
            <CMButton
              variant="ghost"
              size="sm"
              loading={loadingHistory}
              loadingText="Loading..."
              onClick={onLoadOlderHistory}
            >
              Load older
            </CMButton>
          ) : null}
        </div>

        {loadingHistory && messages.length === 0 ? (
          <CMText variant="body" color="secondary" align="center">
            Loading messages...
          </CMText>
        ) : messages.length === 0 ? (
          <CMText variant="body" color="secondary" align="center">
            {selectedUser.isRoom
              ? 'No messages yet. Send a message below to start chatting live!'
              : `No messages from ${selectedUser.fullName} yet.`}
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
              {!message.isOwn && selectedUser.isRoom && message.senderName ? (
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
            selectedUser.isRoom
              ? 'Message ChatMate Global...'
              : 'Send a message to ChatMate Global...'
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
