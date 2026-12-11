import type {
  BackendMessage,
  ChatMessage,
  ChatUser,
  SocketConnectionStatus,
} from '../types/chat'

export const GLOBAL_ROOM_ID = 'global'

export function createGlobalRoomUser(
  connectionStatus: SocketConnectionStatus,
): ChatUser {
  const statusMap: Record<SocketConnectionStatus, ChatUser['status']> = {
    connected: 'online',
    connecting: 'away',
    disconnected: 'offline',
    error: 'offline',
  }

  const labelMap: Record<SocketConnectionStatus, string> = {
    connected: 'Live via Socket.IO',
    connecting: 'Connecting to Socket.IO...',
    disconnected: 'Socket disconnected',
    error: 'Socket connection error',
  }

  return {
    id: GLOBAL_ROOM_ID,
    fullName: 'ChatMate Global',
    emailId: 'All connected users',
    role: 'Live Room',
    isRoom: true,
    status: statusMap[connectionStatus],
    lastSeen: labelMap[connectionStatus],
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

export function mapBackendMessageToChatMessage(
  msg: BackendMessage,
  currentUserId?: number | string,
  currentUserName?: string,
): ChatMessage {
  const isOwn =
    currentUserId !== undefined &&
    String(msg.userId) === String(currentUserId)

  const senderName =
    msg.User?.fullName ||
    (isOwn ? currentUserName || 'You' : `User #${msg.userId}`)

  return {
    id: String(msg.msgId),
    msgId: msg.msgId,
    senderId: String(msg.userId),
    senderName,
    senderPhotoUrl: msg.User?.photoUrl ?? null,
    text: msg.message,
    timestamp: formatMessageTime(msg.createdAt),
    createdAt: msg.createdAt,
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
