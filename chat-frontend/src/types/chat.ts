export type UserPresenceStatus = 'online' | 'away' | 'offline'

export type SocketConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error'

export interface ChatUser {
  id: string
  fullName: string
  emailId: string
  role?: string
  photoUrl?: string | null
  isRoom?: boolean
  roomId?: string
  isPersonalRoom?: boolean
  status: UserPresenceStatus
  lastSeen?: string
  unreadCount?: number
}

export interface ChatMessage {
  id: string
  msgId?: number
  senderId: string
  senderName?: string
  senderPhotoUrl?: string | null
  text: string
  timestamp: string
  createdAt?: string
  isOwn: boolean
}

export interface AuthUserSummary {
  id?: number | string
  fullName: string
  emailId: string
}

export interface BackendMessageUser {
  id: number
  fullName: string
  photoUrl?: string | null
}

export interface BackendMessage {
  msgId: number
  message: string
  userId: number
  createdAt: string
  roomName?: string
  User?: BackendMessageUser | null
}

export interface RoomMessagePayload {
  roomName: string
  message: string
}

export interface IncomingRoomMessage {
  username?: string
  fullName?: string
  userId?: number | string
  roomName?: string
  message: string
  createdAt?: string
  msgId?: number
}

export interface GetMessagesResponse {
  success: boolean
  data: BackendMessage[]
  message?: string
  err?: string
}

export interface SendMessageResponse {
  success: boolean
  message: string
  data?: Omit<BackendMessage, 'User'>
  err?: string
}

export interface HealthResponse {
  message: string
  success: boolean
}

export interface VerifiedUserSummary {
  id: number
  fullName: string
  emailId: string
  photoUrl?: string | null
}

export interface VerifyUserResponse {
  success: boolean
  exists: boolean
  message: string
  roomId?: string
  user?: VerifiedUserSummary
}

export interface SocketAckResponse<T = BackendMessage> {
  success: boolean
  data?: T
  message?: string
}
