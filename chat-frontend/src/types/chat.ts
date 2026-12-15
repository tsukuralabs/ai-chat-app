export type UserPresenceStatus = 'online' | 'away' | 'offline'

export type SocketConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error'

export type GroupRole = 'admin' | 'member'

export interface GroupMember {
  id: number
  fullName: string
  emailId: string
  photoUrl?: string | null
  role: GroupRole
}

export interface GroupSummary {
  id: number
  name: string
  createdBy: number
  role?: GroupRole
  roomName: string
  createdAt?: string
}

export interface GroupDetails extends GroupSummary {
  role: GroupRole
  members: GroupMember[]
}

export interface ChatUser {
  id: string
  fullName: string
  emailId: string
  role?: string
  photoUrl?: string | null
  isRoom?: boolean
  roomId?: string
  isPersonalRoom?: boolean
  isGroup?: boolean
  groupId?: number
  groupRole?: GroupRole
  createdBy?: number
  members?: GroupMember[]
  status: UserPresenceStatus
  lastSeen?: string
  unreadCount?: number
}

export type MessageUploadState = 'uploading' | 'retrying' | 'failed'

export interface AttachmentPayload {
  id: string
  storageKey: string
  fileName: string
  mimeType: string
  fileSize: number
  status?: 'PENDING' | 'UPLOADED'
  url?: string | null
}

export interface ChatMessage {
  id: string
  msgId?: number
  senderId: string
  senderName?: string
  senderPhotoUrl?: string | null
  text: string
  mediaUrl?: string
  fileName?: string
  fileType?: string
  fileSize?: number
  attachmentId?: string
  attachments?: AttachmentPayload[]
  uploadState?: MessageUploadState
  uploadProgress?: number
  uploadAttempt?: number
  uploadError?: string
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
  clientMessageId?: string
  attachmentId?: string
  mediaUrl?: string
  fileUrl?: string
  fileName?: string
  fileType?: string
  fileSize?: number
  attachments?: AttachmentPayload[]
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

export interface SocketJoinRoomAck {
  success: boolean
  roomName?: string
  message?: string
}

export interface BackendGroupMessageUser {
  id: number
  fullName?: string
  emailId?: string
  photoUrl?: string | null
}

export interface BackendGroupMessage {
  msgId: number
  groupId: number
  message: string
  userId: number
  createdAt: string
  User?: BackendGroupMessageUser | null
  attachmentId?: string
  mediaUrl?: string
  fileUrl?: string
  fileName?: string
  fileType?: string
  fileSize?: number
  attachments?: AttachmentPayload[]
}

export interface CreateGroupPayload {
  name: string
  memberIds?: number[]
}

export interface CreateGroupResponse {
  success: boolean
  data: GroupSummary
  message?: string
}

export interface GetUserGroupsResponse {
  success: boolean
  data?: GroupSummary[]
  message?: string
}

export interface GetGroupByIdResponse {
  success: boolean
  data: GroupDetails
  message?: string
}

export interface AddGroupMemberPayload {
  userId?: number
  emailId?: string
}

export interface AddGroupMemberResponse {
  success: boolean
  message: string
  data: GroupMember
}

export interface GroupActionResponse {
  success: boolean
  message: string
}

export interface GetGroupMessagesResponse {
  success: boolean
  data: BackendGroupMessage[]
  message?: string
}

export interface IncomingReceiveMessage {
  id?: string
  msgId?: number
  roomId?: string
  roomName?: string
  groupId?: number
  mediaUrl?: string
  fileUrl?: string
  fileName?: string
  fileType?: string
  message?: string
  caption?: string
  senderId?: number | string
  senderName?: string
  senderEmail?: string
  senderPhotoUrl?: string | null
  sender?: BackendGroupMessageUser | null
  userId?: number | string
  User?: BackendGroupMessageUser | null
  createdAt?: string
}

export interface UploadFileResponse {
  success?: boolean
  message: string
  url: string
  mediaUrl?: string
  fileName: string
  fileType: string
  roomId?: string
  data?: IncomingReceiveMessage
}

export interface PresignedUploadUrlRequest {
  groupId?: number
  roomId?: string
  fileName: string
  mimeType: string
  fileSize: number
}

export interface PresignedUploadUrlResponse {
  success: boolean
  uploadUrl: string
  attachmentId: string
  storageKey: string
  expiresIn: number
  message?: string
  error?: string
}

export type ChatMediaKind = 'image' | 'video' | 'audio' | 'file'

export interface ParsedChatMedia {
  kind: ChatMediaKind
  url: string
  fileName: string
  extension: string
}

export interface AiContextMessage {
  sender: 'me' | 'other'
  text: string
}

export interface AiUserStyle {
  tone?: string
  useEmojis?: boolean
  sampleMessages?: string[]
}

export interface PredictTypingPayload {
  draftText: string
  recentMessages?: AiContextMessage[]
  userStyle?: AiUserStyle | null
}

export interface PredictTypingResponse {
  success: boolean
  suggestions: string[]
  message?: string
  error?: string
}

export interface SmartRepliesPayload {
  incomingMessage: string
  recentMessages?: AiContextMessage[]
  userStyle?: AiUserStyle | null
}

export interface SmartRepliesResponse {
  success: boolean
  replies: string[]
  message?: string
  error?: string
}
