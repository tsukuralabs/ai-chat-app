import type {
  AuthUserSummary,
  BackendGroupMessage,
  ChatMediaKind,
  ChatMessage,
  ChatUser,
  GroupDetails,
  GroupSummary,
  IncomingReceiveMessage,
  IncomingRoomMessage,
  ParsedChatMedia,
  SocketConnectionStatus,
  VerifiedUserSummary,
} from '../types/chat'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const SOCKET_TO_PRESENCE_STATUS: Record<
  SocketConnectionStatus,
  ChatUser['status']
> = {
  connected: 'online',
  connecting: 'away',
  disconnected: 'offline',
  error: 'offline',
}

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim())
}

/**
 * Generates a deterministic unique room ID for a 1-on-1 personal chat
 * so both participants resolve the same room name regardless of who initiates.
 */
export function createPersonalRoomId(
  currentUserEmail: string | undefined,
  targetEmail: string,
): string {
  const normalizedTarget = targetEmail.trim().toLowerCase()
  const normalizedCurrent = currentUserEmail?.trim().toLowerCase()

  if (!normalizedCurrent || !isValidEmail(normalizedCurrent)) {
    return `room:${normalizedTarget}`
  }

  const [first, second] = [normalizedCurrent, normalizedTarget].sort()
  return `room:${first}__${second}`
}

export function createPersonalRoomUser(
  targetEmail: string,
  roomId: string,
  connectionStatus: SocketConnectionStatus,
  verifiedUser?: VerifiedUserSummary,
): ChatUser {
  const normalizedEmail = (verifiedUser?.emailId ?? targetEmail)
    .trim()
    .toLowerCase()

  return {
    id: roomId,
    roomId,
    fullName: verifiedUser?.fullName?.trim() || normalizedEmail,
    emailId: normalizedEmail,
    photoUrl: verifiedUser?.photoUrl ?? null,
    role: 'Personal Room',
    isRoom: true,
    isPersonalRoom: true,
    status: SOCKET_TO_PRESENCE_STATUS[connectionStatus],
    lastSeen:
      connectionStatus === 'connected'
        ? 'Joined personal room'
        : 'Socket disconnected',
    unreadCount: 0,
  }
}

export function createGroupRoomId(groupId: number): string {
  return `group:${groupId}`
}

export function createGroupChatUser(
  group: GroupSummary | GroupDetails,
  connectionStatus: SocketConnectionStatus,
): ChatUser {
  const roomId = group.roomName || createGroupRoomId(group.id)
  const members = 'members' in group && Array.isArray(group.members)
    ? group.members
    : undefined
  const memberLabel = members
    ? `${members.length} ${members.length === 1 ? 'member' : 'members'}`
    : `Group #${group.id}`
  const roleLabel = group.role === 'admin' ? 'Group Admin' : 'Group Member'

  return {
    id: roomId,
    roomId,
    groupId: group.id,
    groupRole: group.role,
    createdBy: group.createdBy,
    members,
    fullName: group.name,
    emailId: memberLabel,
    role: roleLabel,
    photoUrl: null,
    isRoom: true,
    isPersonalRoom: false,
    isGroup: true,
    status: SOCKET_TO_PRESENCE_STATUS[connectionStatus],
    lastSeen:
      connectionStatus === 'connected'
        ? memberLabel
        : 'Socket disconnected',
    unreadCount: 0,
  }
}

export function mapGroupMessageToChatMessage(
  payload: BackendGroupMessage,
  currentUserId?: number | string,
  currentUserName?: string,
): ChatMessage {
  const isOwn =
    currentUserId !== undefined &&
    String(payload.userId) === String(currentUserId)

  const createdAt = payload.createdAt || new Date().toISOString()
  const senderName =
    payload.User?.fullName?.trim() ||
    payload.User?.emailId?.trim() ||
    (isOwn ? currentUserName || 'You' : `User #${payload.userId}`)

  const primaryAttachment = payload.attachments?.[0]
  const mediaUrl =
    (
      payload.mediaUrl ||
      payload.fileUrl ||
      primaryAttachment?.url ||
      undefined
    )?.trim() || undefined

  return {
    id: `group-msg-${payload.msgId}`,
    msgId: payload.msgId,
    senderId: String(payload.userId),
    senderName,
    senderPhotoUrl: payload.User?.photoUrl ?? null,
    text: payload.message,
    mediaUrl,
    fileName: payload.fileName ?? primaryAttachment?.fileName,
    fileType: payload.fileType ?? primaryAttachment?.mimeType,
    fileSize: payload.fileSize ?? primaryAttachment?.fileSize,
    attachmentId: payload.attachmentId ?? primaryAttachment?.id,
    attachments: payload.attachments,
    timestamp: formatMessageTime(createdAt),
    createdAt,
    isOwn,
  }
}

export function formatMessageTime(isoDate?: string): string {
  if (!isoDate) {
    return new Date().toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    })
  }

  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) {
    return ''
  }

  return parsed.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function mapRoomMessageToChatMessage(
  payload: IncomingRoomMessage,
  currentUserId?: number | string,
  currentUserName?: string,
  fallbackSenderName?: string,
): ChatMessage {
  const isOwn =
    payload.userId !== undefined &&
    currentUserId !== undefined &&
    String(payload.userId) === String(currentUserId)

  const createdAt = payload.createdAt || new Date().toISOString()
  const senderName =
    payload.fullName ||
    payload.username ||
    (isOwn ? currentUserName || 'You' : fallbackSenderName || 'Participant')

  const uniqueId =
    payload.msgId !== undefined
      ? `room-msg-${payload.msgId}`
      : payload.clientMessageId
        ? `room-msg-${payload.clientMessageId}`
        : `room-msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

  const primaryAttachment = payload.attachments?.[0]
  const mediaUrl =
    (
      payload.mediaUrl ||
      payload.fileUrl ||
      primaryAttachment?.url ||
      undefined
    )?.trim() || undefined

  return {
    id: uniqueId,
    msgId: payload.msgId,
    senderId: payload.userId !== undefined ? String(payload.userId) : senderName,
    senderName,
    text: payload.message,
    mediaUrl,
    fileName: payload.fileName ?? primaryAttachment?.fileName,
    fileType: payload.fileType ?? primaryAttachment?.mimeType,
    fileSize: payload.fileSize ?? primaryAttachment?.fileSize,
    attachmentId: payload.attachmentId ?? primaryAttachment?.id,
    attachments: payload.attachments,
    timestamp: formatMessageTime(createdAt),
    createdAt,
    isOwn,
  }
}

export function mapReceiveMessageToChatMessage(
  payload: IncomingReceiveMessage,
  currentUserId?: number | string,
  currentUserName?: string,
  fallbackSenderName?: string,
): ChatMessage {
  const rawSenderId =
    payload.senderId ??
    payload.userId ??
    payload.sender?.id ??
    payload.User?.id
  const isOwn =
    rawSenderId !== undefined &&
    rawSenderId !== null &&
    currentUserId !== undefined &&
    String(rawSenderId) === String(currentUserId)

  const createdAt = payload.createdAt || new Date().toISOString()
  const senderName =
    payload.senderName?.trim() ||
    payload.sender?.fullName?.trim() ||
    payload.User?.fullName?.trim() ||
    payload.senderEmail?.trim() ||
    payload.sender?.emailId?.trim() ||
    payload.User?.emailId?.trim() ||
    (isOwn ? currentUserName || 'You' : fallbackSenderName || 'Participant')

  const uniqueId =
    payload.id ||
    (payload.msgId !== undefined
      ? `group-msg-${payload.msgId}`
      : `media-msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)

  const mediaUrl = (payload.mediaUrl || payload.fileUrl)?.trim() || undefined
  const text =
    typeof payload.message === 'string'
      ? payload.message
      : typeof payload.caption === 'string'
        ? payload.caption
        : ''

  return {
    id: uniqueId,
    msgId: payload.msgId,
    senderId:
      rawSenderId !== undefined && rawSenderId !== null
        ? String(rawSenderId)
        : senderName,
    senderName,
    senderPhotoUrl:
      payload.senderPhotoUrl ??
      payload.sender?.photoUrl ??
      payload.User?.photoUrl ??
      null,
    text,
    mediaUrl,
    fileName: payload.fileName,
    fileType: payload.fileType,
    timestamp: formatMessageTime(createdAt),
    createdAt,
    isOwn,
  }
}

export function mergeChatMessages(
  existing: ChatMessage[],
  incoming: ChatMessage[],
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>()

  for (const msg of existing) {
    byId.set(msg.id, msg)
  }

  for (const msg of incoming) {
    const prev = byId.get(msg.id)
    byId.set(msg.id, prev ? { ...prev, ...msg } : msg)
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.createdAt && b.createdAt) {
      const diff =
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      if (diff !== 0) return diff
    }
    return (a.msgId ?? 0) - (b.msgId ?? 0)
  })
}

export function getUserInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

const IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
  'bmp',
  'avif',
  'ico',
])
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'm4v', 'ogv'])
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'opus'])
const DOCUMENT_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'csv',
  'zip',
  'rar',
  '7z',
  'tar',
  'gz',
  'json',
  'md',
])

const URL_PATTERN = /https?:\/\/[^\s<>"'`]+/gi

function isS3Hostname(hostname: string): boolean {
  const lower = hostname.toLowerCase()
  return (
    lower.endsWith('.amazonaws.com') &&
    (lower.includes('.s3.') || lower.startsWith('s3.') || lower.includes('.s3-'))
  )
}

function classifyMediaUrl(
  rawUrl: string,
  fileType?: string,
  fileNameOverride?: string,
): ParsedChatMedia | null {
  try {
    const parsed = new URL(rawUrl)
    if (
      parsed.protocol !== 'http:' &&
      parsed.protocol !== 'https:' &&
      parsed.protocol !== 'blob:'
    ) {
      return null
    }

    const segments = parsed.pathname.split('/').filter(Boolean)
    const rawSegment = segments[segments.length - 1] ?? ''
    let fileName = fileNameOverride?.trim() || rawSegment || 'attachment'
    if (!fileNameOverride) {
      try {
        fileName = decodeURIComponent(fileName)
      } catch {
        // Keep raw segment if URI decoding fails.
      }
    }

    const dotIndex = fileName.lastIndexOf('.')
    const ext =
      dotIndex > 0 && dotIndex < fileName.length - 1
        ? fileName.slice(dotIndex + 1).toLowerCase()
        : ''

    const normalizedMime = fileType?.toLowerCase().trim() || ''
    let kind: ChatMediaKind | null = null
    if (normalizedMime.startsWith('image/')) {
      kind = 'image'
    } else if (normalizedMime.startsWith('video/')) {
      kind = 'video'
    } else if (normalizedMime.startsWith('audio/')) {
      kind = 'audio'
    } else if (IMAGE_EXTENSIONS.has(ext)) {
      kind = 'image'
    } else if (VIDEO_EXTENSIONS.has(ext)) {
      kind = 'video'
    } else if (AUDIO_EXTENSIONS.has(ext)) {
      kind = 'audio'
    } else if (
      normalizedMime ||
      DOCUMENT_EXTENSIONS.has(ext) ||
      isS3Hostname(parsed.hostname)
    ) {
      kind = 'file'
    }

    if (!kind) {
      return null
    }

    return {
      kind,
      url: rawUrl,
      fileName,
      extension: ext ? ext.toUpperCase() : 'FILE',
    }
  } catch {
    return null
  }
}

export function resolveChatMessageMedia(
  message: Pick<ChatMessage, 'text' | 'mediaUrl' | 'fileName' | 'fileType'>,
): {
  captionText: string
  media: ParsedChatMedia[]
} {
  const { captionText, media } = parseMessageMedia(message.text)
  const directUrl = message.mediaUrl?.trim()
  if (!directUrl) {
    return { captionText, media }
  }

  const classified = classifyMediaUrl(
    directUrl,
    message.fileType,
    message.fileName,
  )
  if (!classified) {
    return { captionText, media }
  }

  const deduped = [classified, ...media.filter((item) => item.url !== classified.url)]
  return { captionText, media: deduped }
}

export function parseMessageMedia(text: string): {
  captionText: string
  media: ParsedChatMedia[]
} {
  if (!text) {
    return { captionText: '', media: [] }
  }

  const media: ParsedChatMedia[] = []
  const seenUrls = new Set<string>()
  const captionText = text
    .replace(URL_PATTERN, (match) => {
      const cleaned = match.replace(/[),.!?;:]+$/, '')
      const trailing = match.slice(cleaned.length)
      const classified = classifyMediaUrl(cleaned)
      if (!classified) {
        return match
      }
      if (!seenUrls.has(classified.url)) {
        seenUrls.add(classified.url)
        media.push(classified)
      }
      return trailing
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return { captionText, media }
}

export function composeMediaMessageText(url: string, caption?: string): string {
  const trimmedUrl = url.trim()
  const trimmedCaption = caption?.trim() ?? ''
  return trimmedCaption ? `${trimmedCaption}\n${trimmedUrl}` : trimmedUrl
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return ''
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`
  const mb = kb / 1024
  return `${mb.toFixed(mb >= 10 ? 1 : 2)} MB`
}

const MEDIA_PREVIEW_LABEL: Record<ChatMediaKind, string> = {
  image: 'Photo',
  video: 'Video',
  audio: 'Audio',
  file: 'Attachment',
}

export function formatMessagePreview(
  text: string,
  mediaMessage?: Pick<ChatMessage, 'mediaUrl' | 'fileName' | 'fileType'>,
): string {
  const { captionText, media } = resolveChatMessageMedia({
    text,
    mediaUrl: mediaMessage?.mediaUrl,
    fileName: mediaMessage?.fileName,
    fileType: mediaMessage?.fileType,
  })
  if (media.length === 0) return text

  const first = media[0]
  const label =
    first.kind === 'file' ? `File: ${first.fileName}` : MEDIA_PREVIEW_LABEL[first.kind]

  return captionText ? `${captionText} · ${label}` : label
}

export interface PersistedChatState {
  personalRooms: ChatUser[]
  groups: ChatUser[]
  roomMessages: Record<string, ChatMessage[]>
  activeRoomId: string | null
  selectedUserId: string | null
}

const EMPTY_PERSISTED_CHAT_STATE: PersistedChatState = {
  personalRooms: [],
  groups: [],
  roomMessages: {},
  activeRoomId: null,
  selectedUserId: null,
}

export function getPersistedChatStorageKey(user: AuthUserSummary): string {
  const identity =
    user.id !== undefined && user.id !== null
      ? `id_${String(user.id)}`
      : isValidEmail(user.emailId)
        ? `email_${user.emailId.trim().toLowerCase()}`
        : 'default'
  return `chatmate_personal_state_${identity}`
}

export function loadPersistedChatState(storageKey: string): PersistedChatState {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return EMPTY_PERSISTED_CHAT_STATE

    const parsed = JSON.parse(raw) as Partial<PersistedChatState>
    const personalRooms = Array.isArray(parsed.personalRooms)
      ? parsed.personalRooms.filter(
        (room): room is ChatUser =>
          Boolean(room) &&
          typeof room.id === 'string' &&
          typeof room.emailId === 'string',
      )
      : []

    const groups = Array.isArray(parsed.groups)
      ? parsed.groups.filter(
        (group): group is ChatUser =>
          Boolean(group) &&
          typeof group.id === 'string' &&
          typeof group.fullName === 'string' &&
          typeof group.groupId === 'number',
      )
      : []

    const roomIds = new Set([
      ...personalRooms.map((room) => room.id),
      ...groups.map((group) => group.id),
    ])
    const rawMessages =
      parsed.roomMessages && typeof parsed.roomMessages === 'object'
        ? parsed.roomMessages
        : {}

    const roomMessages: Record<string, ChatMessage[]> = {}
    for (const [roomId, msgs] of Object.entries(rawMessages)) {
      if (Array.isArray(msgs)) {
        roomMessages[roomId] = msgs.filter(
          (msg): msg is ChatMessage =>
            Boolean(msg) &&
            typeof msg.id === 'string' &&
            typeof msg.text === 'string',
        )
      }
    }

    const activeRoomId =
      typeof parsed.activeRoomId === 'string' &&
        roomIds.has(parsed.activeRoomId)
        ? parsed.activeRoomId
        : null

    const selectedUserId =
      typeof parsed.selectedUserId === 'string' &&
        roomIds.has(parsed.selectedUserId)
        ? parsed.selectedUserId
        : null

    return {
      personalRooms,
      groups,
      roomMessages,
      activeRoomId,
      selectedUserId,
    }
  } catch {
    return EMPTY_PERSISTED_CHAT_STATE
  }
}

export function savePersistedChatState(
  storageKey: string,
  state: PersistedChatState,
): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
  } catch {
    // Ignore storage quota or serialization errors so chat stays responsive.
  }
}
