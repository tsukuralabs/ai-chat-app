import { io, type Socket } from 'socket.io-client'
import { API_BASE_URL } from '../api/endpoint'

export function createChatSocket(token: string): Socket {
  return io(API_BASE_URL, {
    auth: { token },
    withCredentials: true,
    transports: ['websocket', 'polling'],
  })
}
