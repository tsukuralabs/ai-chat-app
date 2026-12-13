import type {
  AuthUserSummary,
  BackendGroupMessage,
  ChatMessage,
  ChatUser,
  GroupDetails,
  GroupSummary,
  IncomingRoomMessage,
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

  return {
    id: `group-msg-${payload.msgId}`,
    msgId: payload.msgId,
    senderId: String(payload.userId),
    senderName,
    senderPhotoUrl: payload.User?.photoUrl ?? null,
    text: payload.message,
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
