export type UserPresenceStatus = 'online' | 'away' | 'offline'

export interface ChatUser {
  id: string
  fullName: string
  emailId: string
  role?: string
  status: UserPresenceStatus
  lastSeen?: string
  unreadCount?: number
}

export interface ChatMessage {
  id: string
  senderId: string
  text: string
  timestamp: string
  isOwn: boolean
}

export interface AuthUserSummary {
  id?: number | string
  fullName: string
  emailId: string
}
