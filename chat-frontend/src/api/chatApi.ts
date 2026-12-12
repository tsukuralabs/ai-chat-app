import { ENDPOINTS } from './endpoint'
import type {
  GetMessagesResponse,
  HealthResponse,
  SendMessageResponse,
  VerifyUserResponse,
} from '../types/chat'
import { getAuthToken } from '../utils/auth'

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
  const response = await fetch(ENDPOINTS.VERIFY_USER, {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify({ emailId }),
  })

  const data = (await response.json().catch(() => ({}))) as Partial<VerifyUserResponse>

  if (!response.ok) {
    throw new ApiError(
      data.message || 'User verification failed.',
      response.status,
    )
  }

  return data as VerifyUserResponse
}
