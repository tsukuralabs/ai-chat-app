import axios from 'axios'
import { ENDPOINTS } from './endpoint'
import type {
  AddGroupMemberPayload,
  AddGroupMemberResponse,
  AuthUserSummary,
  CreateGroupPayload,
  CreateGroupResponse,
  GetGroupByIdResponse,
  GetGroupMessagesResponse,
  GetMessagesResponse,
  GetUserGroupsResponse,
  GroupActionResponse,
  HealthResponse,
  PredictTypingPayload,
  PredictTypingResponse,
  PresignedUploadUrlRequest,
  PresignedUploadUrlResponse,
  SendMessageResponse,
  SmartRepliesPayload,
  SmartRepliesResponse,
  TranslateMessagePayload,
  TranslateMessageResponse,
  UploadFileResponse,
  VerifyUserResponse,
} from '../types/chat'
import { getAuthToken } from '../utils/auth'
import {
  compressImageBeforeUpload,
  MAX_UPLOAD_FILE_SIZE_BYTES,
  putFileToPresignedUrlWithRetry,
} from '../utils/fileUpload'

export { MAX_UPLOAD_FILE_SIZE_BYTES }

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function buildAuthHeaders(tokenOverride?: string | null): HeadersInit {
  const token = tokenOverride ?? getAuthToken()
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit,
  fallbackErrorMessage: string,
): Promise<T> {
  const response = await fetch(url, options)
  const data = (await response.json().catch(() => ({}))) as Partial<T> & {
    message?: string
  }

  if (!response.ok) {
    throw new ApiError(
      data.message || fallbackErrorMessage,
      response.status,
    )
  }

  return data as T
}

export async function checkBackendHealth(): Promise<HealthResponse> {
  const response = await fetch(ENDPOINTS.HEALTH, {
    method: 'GET',
  })

  const data = (await response.json().catch(() => ({}))) as Partial<HealthResponse>

  if (!response.ok) {
    throw new ApiError(
      data.message || 'Backend health check failed.',
      response.status,
    )
  }

  return data as HealthResponse
}

export interface FetchMessagesParams {
  page?: number
  limit?: number
  token?: string | null
}

export async function fetchMessagesApi({
  page = 1,
  limit = 50,
  token,
}: FetchMessagesParams = {}): Promise<GetMessagesResponse> {
  const url = new URL(ENDPOINTS.GET_MESSAGES)
  url.searchParams.set('page', String(page))
  url.searchParams.set('limit', String(limit))

  const response = await fetch(url.toString(), {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify({}),
  })

  const data = (await response.json().catch(() => ({}))) as Partial<GetMessagesResponse>

  if (!response.ok) {
    throw new ApiError(
      data.message || 'Failed to fetch messages.',
      response.status,
    )
  }

  return data as GetMessagesResponse
}

export async function sendMessageApi(
  message: string,
  token?: string | null,
): Promise<SendMessageResponse> {
  const response = await fetch(ENDPOINTS.SEND_MESSAGE, {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify({ message }),
  })

  const data = (await response.json().catch(() => ({}))) as Partial<SendMessageResponse>

  if (!response.ok) {
    throw new ApiError(
      data.message || 'Failed to send message.',
      response.status,
    )
  }

  return data as SendMessageResponse
}

export async function verifyUserByEmailApi(
  emailId: string,
  token?: string | null,
): Promise<VerifyUserResponse> {
  return requestJson<VerifyUserResponse>(
    ENDPOINTS.VERIFY_USER,
    {
      method: 'POST',
      headers: buildAuthHeaders(token),
      body: JSON.stringify({ emailId }),
    },
    'User verification failed.',
  )
}

export async function createGroupApi(
  payload: CreateGroupPayload,
  token?: string | null,
): Promise<CreateGroupResponse> {
  return requestJson<CreateGroupResponse>(
    ENDPOINTS.GROUPS,
    {
      method: 'POST',
      headers: buildAuthHeaders(token),
      body: JSON.stringify(payload),
    },
    'Failed to create group.',
  )
}

export async function getUserGroupsApi(
  token?: string | null,
): Promise<GetUserGroupsResponse> {
  return requestJson<GetUserGroupsResponse>(
    ENDPOINTS.GROUPS,
    {
      method: 'GET',
      headers: buildAuthHeaders(token),
    },
    'Failed to fetch groups.',
  )
}

export async function getGroupByIdApi(
  groupId: number,
  token?: string | null,
): Promise<GetGroupByIdResponse> {
  return requestJson<GetGroupByIdResponse>(
    ENDPOINTS.GROUP_BY_ID(groupId),
    {
      method: 'GET',
      headers: buildAuthHeaders(token),
    },
    'Failed to fetch group details.',
  )
}

export async function deleteGroupApi(
  groupId: number,
  token?: string | null,
): Promise<GroupActionResponse> {
  return requestJson<GroupActionResponse>(
    ENDPOINTS.GROUP_BY_ID(groupId),
    {
      method: 'DELETE',
      headers: buildAuthHeaders(token),
    },
    'Failed to delete group.',
  )
}

export async function addGroupMemberApi(
  groupId: number,
  payload: AddGroupMemberPayload,
  token?: string | null,
): Promise<AddGroupMemberResponse> {
  return requestJson<AddGroupMemberResponse>(
    ENDPOINTS.GROUP_MEMBERS(groupId),
    {
      method: 'POST',
      headers: buildAuthHeaders(token),
      body: JSON.stringify(payload),
    },
    'Failed to add group member.',
  )
}

export async function removeGroupMemberApi(
  groupId: number,
  userId: number,
  token?: string | null,
): Promise<GroupActionResponse> {
  return requestJson<GroupActionResponse>(
    ENDPOINTS.GROUP_MEMBER_BY_ID(groupId, userId),
    {
      method: 'DELETE',
      headers: buildAuthHeaders(token),
    },
    'Failed to remove group member.',
  )
}

export async function getGroupMessagesApi(
  groupId: number,
  { page = 1, limit = 50, token }: FetchMessagesParams = {},
): Promise<GetGroupMessagesResponse> {
  const url = new URL(ENDPOINTS.GROUP_MESSAGES(groupId))
  url.searchParams.set('page', String(page))
  url.searchParams.set('limit', String(limit))

  return requestJson<GetGroupMessagesResponse>(
    url.toString(),
    {
      method: 'GET',
      headers: buildAuthHeaders(token),
    },
    'Failed to fetch group messages.',
  )
}

export interface AiRequestOptions {
  token?: string | null
  signal?: AbortSignal
}

/**
 * Fetches real-time predictive typing continuations for the current message draft.
 */
export async function predictTypingApi(
  payload: PredictTypingPayload,
  { token, signal }: AiRequestOptions = {},
): Promise<PredictTypingResponse> {
  return requestJson<PredictTypingResponse>(
    ENDPOINTS.PREDICT_TYPING,
    {
      method: 'POST',
      headers: buildAuthHeaders(token),
      body: JSON.stringify(payload),
      signal,
    },
    'Failed to fetch typing suggestions.',
  )
}

/**
 * Fetches contextual smart-reply options for the latest incoming message.
 */
export async function smartRepliesApi(
  payload: SmartRepliesPayload,
  { token, signal }: AiRequestOptions = {},
): Promise<SmartRepliesResponse> {
  return requestJson<SmartRepliesResponse>(
    ENDPOINTS.SMART_REPLIES,
    {
      method: 'POST',
      headers: buildAuthHeaders(token),
      body: JSON.stringify(payload),
      signal,
    },
    'Failed to fetch smart replies.',
  )
}

/**
 * Translates a chat message into the user's preferred target language.
 */
export async function translateMessageApi(
  payload: TranslateMessagePayload,
  { token, signal }: AiRequestOptions = {},
): Promise<TranslateMessageResponse> {
  return requestJson<TranslateMessageResponse>(
    ENDPOINTS.TRANSLATE,
    {
      method: 'POST',
      headers: buildAuthHeaders(token),
      body: JSON.stringify(payload),
      signal,
    },
    'Failed to translate message.',
  )
}

export interface DirectS3UploadOptions {
  groupId?: number
  roomId?: string
  token?: string | null
  signal?: AbortSignal
  onUploadProgress?: (progressPercent: number) => void
  onRetry?: (attempt: number, maxRetries: number, error: Error) => void
}

export interface DirectS3UploadResult {
  attachmentId: string
  storageKey: string
  file: File
}

export async function requestPresignedUploadUrlApi(
  payload: PresignedUploadUrlRequest,
  token?: string | null,
): Promise<PresignedUploadUrlResponse> {
  return requestJson<PresignedUploadUrlResponse>(
    ENDPOINTS.UPLOAD_URL,
    {
      method: 'POST',
      headers: buildAuthHeaders(token),
      body: JSON.stringify(payload),
    },
    'Failed to initialize file upload.',
  )
}

/**
 * Compresses large images on the client, requests a short-lived S3 pre-signed
 * PUT URL from the backend, and uploads the file directly to S3 with retries.
 */
export async function uploadFileDirectToS3Api(
  rawFile: File,
  {
    groupId,
    roomId,
    token,
    signal,
    onUploadProgress,
    onRetry,
  }: DirectS3UploadOptions,
): Promise<DirectS3UploadResult> {
  const preparedFile = await compressImageBeforeUpload(rawFile)

  if (preparedFile.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
    throw new ApiError('File size exceeds the 20 MB limit.', 400)
  }

  const mimeType = preparedFile.type || 'application/octet-stream'
  const presigned = await requestPresignedUploadUrlApi(
    {
      ...(groupId ? { groupId } : {}),
      ...(roomId ? { roomId } : {}),
      fileName: preparedFile.name,
      mimeType,
      fileSize: preparedFile.size,
    },
    token,
  )

  if (!presigned.uploadUrl || !presigned.attachmentId) {
    throw new ApiError('Server did not return a valid S3 upload URL.', 502)
  }

  await putFileToPresignedUrlWithRetry(presigned.uploadUrl, preparedFile, {
    signal,
    onUploadProgress,
    onRetry,
  })

  return {
    attachmentId: presigned.attachmentId,
    storageKey: presigned.storageKey,
    file: preparedFile,
  }
}

export interface UploadFileOptions {
  roomId: string
  sender?: AuthUserSummary
  message?: string
  token?: string | null
  onUploadProgress?: (progressPercent: number) => void
  signal?: AbortSignal
}

export async function uploadFileApi(
  file: File,
  { roomId, sender, message, token, onUploadProgress, signal }: UploadFileOptions,
): Promise<UploadFileResponse> {
  if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
    throw new ApiError('File size exceeds the 20 MB limit.', 400)
  }

  const trimmedRoomId = roomId.trim()
  if (!trimmedRoomId) {
    throw new ApiError('Room ID is required to upload a file.', 400)
  }

  const formData = new FormData()
  formData.append('file', file)
  formData.append('roomId', trimmedRoomId)

  if (message?.trim()) {
    formData.append('message', message.trim())
  }

  if (sender) {
    const senderInfo = {
      id: sender.id,
      fullName: sender.fullName,
      emailId: sender.emailId,
    }
    formData.append('sender', JSON.stringify(senderInfo))
    if (sender.id !== undefined && sender.id !== null) {
      formData.append('senderId', String(sender.id))
    }
    if (sender.fullName) {
      formData.append('senderName', sender.fullName)
    }
    if (sender.emailId) {
      formData.append('senderEmail', sender.emailId)
    }
  }

  const authToken = token ?? getAuthToken()

  try {
    const response = await axios.post<UploadFileResponse>(
      ENDPOINTS.UPLOAD,
      formData,
      {
        headers: authToken
          ? { Authorization: `Bearer ${authToken}` }
          : undefined,
        signal,
        onUploadProgress: (progressEvent) => {
          if (!onUploadProgress || !progressEvent.total) return
          const percent = Math.min(
            100,
            Math.round((progressEvent.loaded * 100) / progressEvent.total),
          )
          onUploadProgress(percent)
        },
      },
    )

    if (!response.data?.url && !response.data?.mediaUrl) {
      throw new ApiError(
        'Upload succeeded but no file URL was returned.',
        502,
      )
    }

    console.log('Upload API response (S3 URL):', response.data)

    return response.data
  } catch (err) {
    if (err instanceof ApiError) {
      throw err
    }

    if (axios.isAxiosError<{ error?: string; message?: string }>(err)) {
      const serverMessage =
        err.response?.data?.error ||
        err.response?.data?.message ||
        err.message ||
        'Failed to upload file.'
      throw new ApiError(serverMessage, err.response?.status ?? 500)
    }

    throw new ApiError(
      err instanceof Error ? err.message : 'Failed to upload file.',
      500,
    )
  }
}
