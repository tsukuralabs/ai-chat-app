export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'

export const ENDPOINTS = {
  HEALTH: `${API_BASE_URL}/`,
  SIGNUP: `${API_BASE_URL}/signup`,
  LOGIN: `${API_BASE_URL}/login`,
  SEND_MESSAGE: `${API_BASE_URL}/sendMessage`,
  GET_MESSAGES: `${API_BASE_URL}/getMessage`,
  VERIFY_USER: `${API_BASE_URL}/verifyUser`,
  GROUPS: `${API_BASE_URL}/`,
  GROUP_BY_ID: (groupId: number | string) => `${API_BASE_URL}/${groupId}`,
  GROUP_MEMBERS: (groupId: number | string) =>
    `${API_BASE_URL}/${groupId}/members`,
  GROUP_MEMBER_BY_ID: (groupId: number | string, userId: number | string) =>
    `${API_BASE_URL}/${groupId}/members/${userId}`,
  GROUP_MESSAGES: (groupId: number | string) =>
    `${API_BASE_URL}/${groupId}/messages`,
  UPLOAD: import.meta.env.VITE_UPLOAD_URL || `${API_BASE_URL}/upload`,
  UPLOAD_URL: `${API_BASE_URL}/api/files/upload-url`,
  PREDICT_TYPING: `${API_BASE_URL}/predict-typing`,
  SMART_REPLIES: `${API_BASE_URL}/smart-replies`,
  TRANSLATE: `${API_BASE_URL}/translate`,
} as const
