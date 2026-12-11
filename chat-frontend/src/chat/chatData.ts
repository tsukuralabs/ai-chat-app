import type { ChatMessage, ChatUser } from '../types/chat'

export const INITIAL_CHAT_USERS: ChatUser[] = [
  {
    id: 'user-1',
    fullName: 'Aarav Sharma',
    emailId: 'aarav.sharma@chatmate.app',
    role: 'Product Designer',
    status: 'online',
    lastSeen: 'Active now',
    unreadCount: 2,
  },
  {
    id: 'user-2',
    fullName: 'Priya Nair',
    emailId: 'priya.nair@chatmate.app',
    role: 'Frontend Engineer',
    status: 'online',
    lastSeen: 'Active now',
    unreadCount: 0,
  },
  {
    id: 'user-3',
    fullName: 'Kabir Mehta',
    emailId: 'kabir.mehta@chatmate.app',
    role: 'Backend Architect',
    status: 'away',
    lastSeen: 'Last seen 14m ago',
    unreadCount: 1,
  },
  {
    id: 'user-4',
    fullName: 'Sneha Verma',
    emailId: 'sneha.verma@chatmate.app',
    role: 'QA Lead',
    status: 'offline',
    lastSeen: 'Last seen yesterday',
    unreadCount: 0,
  },
  {
    id: 'user-5',
    fullName: 'Rohan Kapoor',
    emailId: 'rohan.kapoor@chatmate.app',
    role: 'Mobile Developer',
    status: 'online',
    lastSeen: 'Active now',
    unreadCount: 0,
  },
]

export const INITIAL_MESSAGES_BY_USER: Record<string, ChatMessage[]> = {
  'user-1': [
    {
      id: 'm-101',
      senderId: 'user-1',
      text: 'Hey! Did you get a chance to check the updated ChatMate sidebar layout?',
      timestamp: '10:12 AM',
      isOwn: false,
    },
    {
      id: 'm-102',
      senderId: 'me',
      text: 'Yes, looking at it now. The indigo accent and clean spacing feel super crisp.',
      timestamp: '10:15 AM',
      isOwn: true,
    },
    {
      id: 'm-103',
      senderId: 'user-1',
      text: 'Awesome! Let me know once the chat header is hooked up.',
      timestamp: '10:17 AM',
      isOwn: false,
    },
    {
      id: 'm-104',
      senderId: 'user-1',
      text: 'Also, are we syncing for the design review at 3 PM?',
      timestamp: '10:18 AM',
      isOwn: false,
    },
  ],
  'user-2': [
    {
      id: 'm-201',
      senderId: 'me',
      text: 'Hi Priya, pushed the common CMText and CMButton components.',
      timestamp: '9:30 AM',
      isOwn: true,
    },
    {
      id: 'm-202',
      senderId: 'user-2',
      text: 'Nice! I will reuse them in the settings modal next.',
      timestamp: '9:42 AM',
      isOwn: false,
    },
  ],
  'user-3': [
    {
      id: 'm-301',
      senderId: 'user-3',
      text: 'Auth endpoints are running on port 4000. Ready when you test WebSockets.',
      timestamp: 'Yesterday',
      isOwn: false,
    },
  ],
  'user-4': [
    {
      id: 'm-401',
      senderId: 'me',
      text: 'Login and signup validation tests passed on Chrome and Safari.',
      timestamp: 'Yesterday',
      isOwn: true,
    },
    {
      id: 'm-402',
      senderId: 'user-4',
      text: 'Great, I marked those cases green in our release checklist.',
      timestamp: 'Yesterday',
      isOwn: false,
    },
  ],
  'user-5': [
    {
      id: 'm-501',
      senderId: 'user-5',
      text: 'Welcome to ChatMate! Ping me anytime if you want to test mobile breakpoints.',
      timestamp: 'Mon',
      isOwn: false,
    },
  ],
}

export function getUserInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}
