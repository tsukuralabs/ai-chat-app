import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  ChangeEvent,
  ClipboardEvent,
  DragEvent,
  FormEvent,
  KeyboardEvent,
} from 'react'
import { MAX_UPLOAD_FILE_SIZE_BYTES } from '../api/chatApi'
import {
  appendTypingSuggestion,
  useAiSuggestions,
} from '../customHooks/useAiSuggestions'
import {
  TRANSLATION_LANGUAGE_OPTIONS,
  useMessageTranslation,
} from '../customHooks/useMessageTranslation'
import type {
  ChatMessage,
  ChatUser,
  ParsedChatMedia,
  SocketConnectionStatus,
} from '../types/chat'
import { CMButton } from '../components/commonComponents/CMButton'
import { CMText } from '../components/commonComponents/CMText'
import { ChatWindowHeader } from '../components/commonComponents/chatWindowHeader'
import {
  ChatIllustration,
  DownloadIcon,
  FileIcon,
  PaperclipIcon,
  SendIcon,
  SparklesIcon,
  TranslateIcon,
  UsersIcon,
  XIcon,
} from '../components/Icons'
import { formatFileSize, resolveChatMessageMedia } from '../utils/chat'
import { GroupDetailsPanel } from './GroupDetailsPanel'
import './chat.css'

function ChatMediaItem({
  item,
  isOwn,
}: {
  item: ParsedChatMedia
  isOwn: boolean
}) {
  const [imageLoadFailed, setImageLoadFailed] = useState(false)

  if (item.kind === 'image' && !imageLoadFailed) {
    return (
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="chat-message-media__image-link"
        title={`Open ${item.fileName}`}
      >
        <img
          src={item.url}
          alt={item.fileName}
          loading="lazy"
          className="chat-message-media__image"
          onError={() => setImageLoadFailed(true)}
        />
      </a>
    )
  }

  if (item.kind === 'video') {
    return (
      <video
        src={item.url}
        controls
        preload="metadata"
        className="chat-message-media__video"
      />
    )
  }

  if (item.kind === 'audio') {
    return (
      <audio
        src={item.url}
        controls
        preload="metadata"
        className="chat-message-media__audio"
      />
    )
  }

  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      download={item.fileName}
      className={`chat-message-file ${
        isOwn ? 'chat-message-file--outgoing' : 'chat-message-file--incoming'
      }`}
    >
      <span className="chat-message-file__icon" aria-hidden="true">
        <FileIcon width={18} height={18} />
      </span>
      <span className="chat-message-file__meta">
        <span className="chat-message-file__name">{item.fileName}</span>
        <span className="chat-message-file__ext">{item.extension}</span>
      </span>
      <span className="chat-message-file__action" aria-hidden="true">
        <DownloadIcon width={16} height={16} />
      </span>
    </a>
  )
}

export interface ChatWindowProps {
  selectedUser: ChatUser | null
  messages: ChatMessage[]
  currentUserId?: number | string
  authToken?: string | null
  connectionStatus: SocketConnectionStatus
  sendingMessage?: boolean
  uploadingFile?: boolean
  uploadProgress?: number | null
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
  onSendMessage: (
    text: string,
    file?: File | null,
  ) => Promise<boolean | void> | void
  onRetryUpload?: (messageId: string) => Promise<void> | void
  onDismissFailedUpload?: (roomId: string, messageId: string) => void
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
  authToken,
  connectionStatus,
  sendingMessage = false,
  uploadingFile = false,
  uploadProgress = null,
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
  onRetryUpload,
  onDismissFailedUpload,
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
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const [isInfoOpen, setIsInfoOpen] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const composerInputRef = useRef<HTMLInputElement | null>(null)

  const activeRoomId = selectedUser ? (selectedUser.roomId ?? selectedUser.id) : null
  const {
    typingSuggestions,
    loadingTypingSuggestions,
    smartReplies,
    loadingSmartReplies,
    markTypingSuggestionAccepted,
    clearSmartReplies,
  } = useAiSuggestions({
    roomId: activeRoomId,
    messages,
    draft,
    token: authToken,
    disabled: !selectedUser || sendingMessage,
  })

  const {
    preferredLanguage,
    setPreferredLanguage,
    toggleOriginalMessage,
    getMessageTranslationView,
  } = useMessageTranslation({
    messages,
    currentUserId,
    token: authToken,
  })

  const previewUrl = useMemo(() => {
    if (!selectedFile || !selectedFile.type.startsWith('image/')) {
      return null
    }
    return URL.createObjectURL(selectedFile)
  }, [selectedFile])

  useEffect(() => {
    if (!previewUrl) return
    return () => {
      URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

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

  const clearSelectedFile = () => {
    setSelectedFile(null)
    setFileError(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleSelectFile = (file: File | null | undefined) => {
    if (!file) return
    if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
      setFileError(
        `File "${file.name}" (${formatFileSize(file.size)}) exceeds the 20 MB limit.`,
      )
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
      return
    }
    setFileError(null)
    setSelectedFile(file)
  }

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleSelectFile(event.target.files?.[0])
  }

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const items = event.clipboardData?.items
    if (!items) return

    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const pastedFile = item.getAsFile()
        if (pastedFile) {
          event.preventDefault()
          handleSelectFile(pastedFile)
          break
        }
      }
    }
  }

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    if (!isDraggingFile) {
      setIsDraggingFile(true)
    }
  }

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setIsDraggingFile(false)
  }

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    setIsDraggingFile(false)
    if (sendingMessage) return
    const droppedFile = event.dataTransfer.files?.[0]
    handleSelectFile(droppedFile)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = draft.trim()
    if ((!trimmed && !selectedFile) || sendingMessage) return

    const fileToSend = selectedFile
    const result = await onSendMessage(trimmed, fileToSend)
    if (result !== false) {
      setDraft('')
      clearSelectedFile()
      clearSmartReplies()
    }
  }

  const handleAcceptTypingSuggestion = (suggestion: string) => {
    const nextDraft = appendTypingSuggestion(draft, suggestion)
    markTypingSuggestionAccepted(nextDraft)
    setDraft(nextDraft)
    composerInputRef.current?.focus()
  }

  const handleSelectSmartReply = async (reply: string) => {
    if (sendingMessage) return
    clearSmartReplies()
    const result = await onSendMessage(reply)
    if (result === false) {
      setDraft(reply)
      composerInputRef.current?.focus()
    }
  }

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (
      event.key === 'Tab' &&
      !event.shiftKey &&
      typingSuggestions.length > 0 &&
      draft.trim().length >= 2
    ) {
      event.preventDefault()
      handleAcceptTypingSuggestion(typingSuggestions[0])
    }
  }

  const showTypingBar =
    draft.trim().length >= 2 &&
    (typingSuggestions.length > 0 || loadingTypingSuggestions)
  const showSmartReplyBar =
    draft.trim().length === 0 &&
    !selectedFile &&
    (smartReplies.length > 0 || loadingSmartReplies)

  const roomId = selectedUser.roomId ?? selectedUser.id
  const activeError = sendError || fileError

  return (
    <section
      className={`chat-window ${isDraggingFile ? 'chat-window--drag-over' : ''}`.trim()}
      aria-label={`Chat with ${selectedUser.fullName}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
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

      {activeError ? (
        <div
          className="chat-window__status-banner chat-window__status-banner--error"
          role="alert"
        >
          <CMText variant="caption" color="danger">
            {activeError}
          </CMText>
          {sendError && onDismissSendError ? (
            <CMButton variant="ghost" size="sm" onClick={onDismissSendError}>
              Dismiss
            </CMButton>
          ) : (
            <CMButton
              variant="ghost"
              size="sm"
              onClick={() => setFileError(null)}
            >
              Dismiss
            </CMButton>
          )}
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

          <label
            className="chat-window__translate-select-wrap"
            title="Preferred message language"
          >
            <TranslateIcon width={14} height={14} />
            <select
              className="chat-window__translate-select"
              aria-label="Preferred translation language"
              value={preferredLanguage ?? ''}
              onChange={(e) =>
                setPreferredLanguage(e.target.value ? e.target.value : null)
              }
            >
              <option value="">Original</option>
              {TRANSLATION_LANGUAGE_OPTIONS.map((language) => (
                <option key={language} value={language}>
                  {language}
                </option>
              ))}
            </select>
          </label>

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
          messages.map((message) => {
            const { captionText, media } = resolveChatMessageMedia(message)
            const translation = captionText
              ? getMessageTranslationView(message, captionText)
              : null

            return (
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
                  } ${
                    message.uploadState === 'failed'
                      ? 'chat-message-bubble--upload-failed'
                      : ''
                  }`.trim()}
                >
                  {media.length > 0 ? (
                    <div className="chat-message-media">
                      {media.map((item) => (
                        <ChatMediaItem
                          key={item.url}
                          item={item}
                          isOwn={message.isOwn}
                        />
                      ))}
                    </div>
                  ) : null}

                  {message.uploadState === 'uploading' ||
                  message.uploadState === 'retrying' ? (
                    <div className="chat-message-upload-status">
                      <div className="chat-message-upload-status__row">
                        <span className="chat-message-upload-status__label">
                          {message.uploadState === 'retrying'
                            ? `Retrying upload (${message.uploadAttempt ?? 1}/3)...`
                            : `Uploading${
                                typeof message.uploadProgress === 'number'
                                  ? ` ${message.uploadProgress}%`
                                  : '...'
                              }`}
                        </span>
                      </div>
                      <div
                        className="chat-message-upload-status__bar"
                        role="progressbar"
                        aria-valuenow={message.uploadProgress ?? 0}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="chat-message-upload-status__fill"
                          style={{
                            width: `${message.uploadProgress ?? 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : null}

                  {message.uploadState === 'failed' ? (
                    <div className="chat-message-upload-failed">
                      <button
                        type="button"
                        className="chat-message-upload-failed__retry"
                        onClick={() => void onRetryUpload?.(message.id)}
                      >
                        Tap to retry
                      </button>
                      {message.uploadError ? (
                        <span className="chat-message-upload-failed__error">
                          {message.uploadError}
                        </span>
                      ) : null}
                      {onDismissFailedUpload ? (
                        <button
                          type="button"
                          className="chat-message-upload-failed__dismiss"
                          onClick={() =>
                            onDismissFailedUpload(roomId, message.id)
                          }
                          aria-label="Discard failed upload"
                        >
                          Discard
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {captionText ? (
                    <>
                      <CMText
                        variant="body"
                        color={message.isOwn ? 'inverse' : 'default'}
                        className="chat-message-bubble__text"
                      >
                        {translation ? translation.displayText : captionText}
                      </CMText>

                      {translation?.hasTranslation ? (
                        <div className="chat-message-translation">
                          <span className="chat-message-translation__meta">
                            {translation.showingOriginal
                              ? 'Original'
                              : translation.detectedLanguage
                                ? `Translated from ${translation.detectedLanguage}`
                                : `Translated to ${translation.targetLanguage ?? ''}`}
                          </span>
                          <button
                            type="button"
                            className="chat-message-translation__toggle"
                            onClick={() => toggleOriginalMessage(message.id)}
                          >
                            {translation.showingOriginal
                              ? 'Show translation'
                              : 'See original'}
                          </button>
                        </div>
                      ) : translation?.isTranslating ? (
                        <span className="chat-message-translation__status">
                          Translating...
                        </span>
                      ) : null}
                    </>
                  ) : null}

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
            )
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {selectedFile ? (
        <div className="chat-window__attachment-bar">
          <div className="chat-window__attachment-preview">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={selectedFile.name}
                className="chat-window__attachment-thumb"
              />
            ) : (
              <span className="chat-window__attachment-icon" aria-hidden="true">
                <FileIcon width={18} height={18} />
              </span>
            )}
            <div className="chat-window__attachment-meta">
              <CMText variant="label" weight="semibold" truncate>
                {selectedFile.name}
              </CMText>
              <CMText variant="caption" color="secondary">
                {uploadingFile
                  ? `Uploading to S3${
                      uploadProgress !== null ? ` (${uploadProgress}%)` : '...'
                    }`
                  : formatFileSize(selectedFile.size)}
              </CMText>
            </div>
          </div>

          {!uploadingFile ? (
            <button
              type="button"
              className="chat-window__attachment-remove"
              onClick={clearSelectedFile}
              aria-label="Remove attached file"
              title="Remove attachment"
            >
              <XIcon width={16} height={16} />
            </button>
          ) : null}

          {uploadingFile && uploadProgress !== null ? (
            <div
              className="chat-window__upload-progress"
              role="progressbar"
              aria-valuenow={uploadProgress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="chat-window__upload-progress-fill"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {showTypingBar || showSmartReplyBar ? (
        <div
          className="chat-window__ai-bar"
          aria-live="polite"
          aria-label={showTypingBar ? 'Typing suggestions' : 'Smart replies'}
        >
          <span className="chat-window__ai-label">
            <SparklesIcon width={14} height={14} />
            <span>{showTypingBar ? 'Suggest' : 'Reply'}</span>
          </span>

          {showTypingBar ? (
            typingSuggestions.length > 0 ? (
              <div className="chat-window__ai-chips">
                {typingSuggestions.map((suggestion, index) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="chat-window__ai-chip chat-window__ai-chip--typing"
                    onClick={() => handleAcceptTypingSuggestion(suggestion)}
                    title={
                      index === 0
                        ? `Insert "${suggestion}" (Tab)`
                        : `Insert "${suggestion}"`
                    }
                  >
                    <span>{suggestion}</span>
                    {index === 0 ? (
                      <kbd className="chat-window__ai-kbd">Tab</kbd>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : (
              <span className="chat-window__ai-loading">
                Predicting continuation...
              </span>
            )
          ) : smartReplies.length > 0 ? (
            <div className="chat-window__ai-chips">
              {smartReplies.map((reply) => (
                <button
                  key={reply}
                  type="button"
                  className="chat-window__ai-chip"
                  onClick={() => void handleSelectSmartReply(reply)}
                  disabled={sendingMessage}
                >
                  {reply}
                </button>
              ))}
            </div>
          ) : (
            <span className="chat-window__ai-loading">
              Generating smart replies...
            </span>
          )}
        </div>
      ) : null}

      <form className="chat-window__composer" onSubmit={handleSubmit}>
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileInputChange}
          className="chat-window__file-input"
          aria-label="Attach media or file"
          disabled={sendingMessage}
        />
        <button
          type="button"
          className="chat-window__attach-btn"
          onClick={() => fileInputRef.current?.click()}
          disabled={sendingMessage}
          aria-label="Attach file (max 20 MB)"
          title="Attach file (max 20 MB)"
        >
          <PaperclipIcon width={18} height={18} />
        </button>
        <input
          ref={composerInputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleComposerKeyDown}
          onPaste={handlePaste}
          placeholder={
            selectedFile
              ? 'Add a caption (optional)...'
              : selectedUser.isGroup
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
          disabled={!draft.trim() && !selectedFile}
          rightIcon={<SendIcon width={16} height={16} />}
        >
          Send
        </CMButton>
      </form>
    </section>
  )
}
