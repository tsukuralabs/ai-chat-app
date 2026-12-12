import type {
  ChatMessage,
  ChatUser,
  IncomingRoomMessage,
  SocketConnectionStatus,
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
): ChatUser {
  const normalizedEmail = targetEmail.trim().toLowerCase()

  return {
    id: roomId,
    roomId,
    fullName: normalizedEmail,
    emailId: normalizedEmail,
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
      : `room-msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

  return {
    id: uniqueId,
    msgId: payload.msgId,
    senderId: payload.userId !== undefined ? String(payload.userId) : senderName,
    senderName,
    text: payload.message,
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
