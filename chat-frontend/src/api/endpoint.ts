export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'

export const ENDPOINTS = {
  HEALTH: `${API_BASE_URL}/`,
  SIGNUP: `${API_BASE_URL}/signup`,
  LOGIN: `${API_BASE_URL}/login`,
  SEND_MESSAGE: `${API_BASE_URL}/sendMessage`,
  GET_MESSAGES: `${API_BASE_URL}/getMessage`,
  VERIFY_USER: `${API_BASE_URL}/verifyUser`,
} as const
