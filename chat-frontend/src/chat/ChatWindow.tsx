import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ChatMessage, ChatUser } from '../types/chat'
import { CMButton } from '../components/commonComponents/CMButton'
import { CMText } from '../components/commonComponents/CMText'
import { ChatWindowHeader } from '../components/commonComponents/chatWindowHeader'
import { ChatIllustration, SendIcon } from '../components/Icons'
import './chat.css'

export interface ChatWindowProps {
  selectedUser: ChatUser | null
  messages: ChatMessage[]
  onSendMessage: (text: string) => void
  onBack?: () => void
}

/**
 * Chat conversation view specific to the selected user, including header,
 * message thread, and message composer.
 */
export function ChatWindow({
  selectedUser,
  messages,
  onSendMessage,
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
            Choose a user from the sidebar to open their chat window.
          </CMText>
        </div>
      </section>
    )
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed) return

    onSendMessage(trimmed)
    setDraft('')
  }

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
          {selectedUser.role ? (
            <CMText variant="caption" color="secondary">
              Role: {selectedUser.role}
            </CMText>
          ) : null}
        </div>
      ) : null}

      <div className="chat-window__messages">
        <div className="chat-window__date-pill">
          <CMText variant="caption" color="secondary" weight="medium">
            Conversation with {selectedUser.fullName}
          </CMText>
        </div>

        {messages.length === 0 ? (
          <CMText variant="body" color="secondary" align="center">
            No messages yet. Say hello to {selectedUser.fullName}!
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
          placeholder={`Message ${selectedUser.fullName}...`}
          aria-label={`Message ${selectedUser.fullName}`}
          className="chat-window__input"
        />
        <CMButton
          type="submit"
          variant="primary"
          size="md"
          disabled={!draft.trim()}
          rightIcon={<SendIcon width={16} height={16} />}
        >
          Send
        </CMButton>
      </form>
    </section>
  )
}
