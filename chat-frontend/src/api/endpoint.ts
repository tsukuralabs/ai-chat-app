const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'

export const ENDPOINTS = {
  SIGNUP: `${API_BASE_URL}/signup`,
  LOGIN: `${API_BASE_URL}/login`,
} as const
