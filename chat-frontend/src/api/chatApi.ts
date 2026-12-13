import { ENDPOINTS } from './endpoint'
import type {
  AddGroupMemberPayload,
  AddGroupMemberResponse,
  CreateGroupPayload,
  CreateGroupResponse,
  GetGroupByIdResponse,
  GetGroupMessagesResponse,
  GetMessagesResponse,
  GetUserGroupsResponse,
  GroupActionResponse,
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
