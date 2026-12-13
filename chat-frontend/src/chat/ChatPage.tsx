import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  addGroupMemberApi,
  ApiError,
  createGroupApi,
  deleteGroupApi,
  getGroupByIdApi,
  getGroupMessagesApi,
  getUserGroupsApi,
  removeGroupMemberApi,
  uploadFileApi,
  verifyUserByEmailApi,
} from '../api/chatApi'
import { useSocketChat } from '../customHooks/useSocketChat'
import type {
  AuthUserSummary,
  BackendGroupMessage,
  ChatMessage,
  ChatUser,
  GroupDetails,
  GroupSummary,
  IncomingReceiveMessage,
  IncomingRoomMessage,
} from '../types/chat'
import { clearAuthSession, getAuthToken, readCurrentUser } from '../utils/auth'
import {
  createGroupChatUser,
  createGroupRoomId,
  createPersonalRoomId,
  createPersonalRoomUser,
  getPersistedChatStorageKey,
  isValidEmail,
  loadPersistedChatState,
  mapGroupMessageToChatMessage,
  mapReceiveMessageToChatMessage,
  mapRoomMessageToChatMessage,
  mergeChatMessages,
  savePersistedChatState,
} from '../utils/chat'
import { ChatWindow } from './ChatWindow'
import { CreateGroupModal } from './CreateGroupModal'
import { UserSidebar } from './UserSidebar'
import './chat.css'

const ROOM_ECHO_TTL_MS = 15000
const GROUP_MESSAGES_PAGE_SIZE = 50

interface PendingRoomEcho {
  roomId: string
  text: string
  createdAt: number
}

/**
 * Main authenticated chat workspace combining UserSidebar, ChatWindow,
 * and Socket.IO personal room messaging.
 */
export function ChatPage() {
  const navigate = useNavigate()
  const token = useMemo(() => getAuthToken(), [])
  const [currentUser] = useState<AuthUserSummary>(() => readCurrentUser())
  const storageKey = useMemo(
    () => getPersistedChatStorageKey(currentUser),
    [currentUser],
  )
  const [initialPersistedState] = useState(() =>
    loadPersistedChatState(storageKey),
  )
  const [personalRooms, setPersonalRooms] = useState<ChatUser[]>(
    initialPersistedState.personalRooms,
  )
  const [groups, setGroups] = useState<ChatUser[]>(initialPersistedState.groups)
  const [roomMessages, setRoomMessages] = useState<Record<string, ChatMessage[]>>(
    initialPersistedState.roomMessages,
  )
  const [activeRoomId, setActiveRoomId] = useState<string | null>(
    initialPersistedState.activeRoomId,
  )
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    initialPersistedState.selectedUserId,
  )
  const [roomError, setRoomError] = useState<string | null>(null)
  const [joiningRoom, setJoiningRoom] = useState(false)
  const [mobileChatOpen, setMobileChatOpen] = useState(
    Boolean(initialPersistedState.selectedUserId),
  )
  const [sendingMessage, setSendingMessage] = useState(false)
  const [uploadingFile, setUploadingFile] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)

  const [createGroupModalOpen, setCreateGroupModalOpen] = useState(false)
  const [creatingGroup, setCreatingGroup] = useState(false)
  const [openingGroup, setOpeningGroup] = useState(false)
  const [groupModalError, setGroupModalError] = useState<string | null>(null)
  const [groupDetailsLoading, setGroupDetailsLoading] = useState(false)
  const [groupMessagesLoading, setGroupMessagesLoading] = useState(false)
  const [groupPageById, setGroupPageById] = useState<Record<number, number>>({})
  const [groupHasMoreById, setGroupHasMoreById] = useState<
    Record<number, boolean>
  >({})
  const [addingGroupMember, setAddingGroupMember] = useState(false)
  const [removingGroupMemberId, setRemovingGroupMemberId] = useState<
    number | null
  >(null)
  const [leavingGroup, setLeavingGroup] = useState(false)
  const [deletingGroup, setDeletingGroup] = useState(false)
  const [groupActionError, setGroupActionError] = useState<string | null>(null)

  const selectedUserIdRef = useRef(selectedUserId)
  useEffect(() => {
    selectedUserIdRef.current = selectedUserId
  }, [selectedUserId])

  const activeRoomIdRef = useRef(activeRoomId)
  useEffect(() => {
    activeRoomIdRef.current = activeRoomId
  }, [activeRoomId])

  const personalRoomsRef = useRef(personalRooms)
  useEffect(() => {
    personalRoomsRef.current = personalRooms
  }, [personalRooms])

  const groupsRef = useRef(groups)
  useEffect(() => {
    groupsRef.current = groups
  }, [groups])

  const joinedGroupRoomsRef = useRef<Set<string>>(new Set())
  const pendingRoomEchoesRef = useRef<PendingRoomEcho[]>([])

  const currentUserRef = useRef(currentUser)
  useEffect(() => {
    currentUserRef.current = currentUser
  }, [currentUser])

  const handleIncomingRoomMessage = useCallback(
    (payload: IncomingRoomMessage) => {
      const trimmedMessage =
        typeof payload.message === 'string' ? payload.message.trim() : ''
      if (!trimmedMessage) return

      const targetRoomId = payload.roomName?.trim() || activeRoomIdRef.current
      if (!targetRoomId) return

      const now = Date.now()
      pendingRoomEchoesRef.current = pendingRoomEchoesRef.current.filter(
        (entry) => now - entry.createdAt < ROOM_ECHO_TTL_MS,
      )

      // roomChatHandler.js emits 'new-msg' back to everyone in the room without userId.
      // Skip our own echoed message since we already rendered it when sending.
      if (payload.userId === undefined) {
        const echoIdx = pendingRoomEchoesRef.current.findIndex(
          (entry) =>
            entry.roomId === targetRoomId && entry.text === trimmedMessage,
        )
        if (echoIdx !== -1) {
          pendingRoomEchoesRef.current.splice(echoIdx, 1)
          return
        }
      }

      const me = currentUserRef.current
      const roomUser = personalRoomsRef.current.find(
        (room) => room.id === targetRoomId,
      )
      const mapped = mapRoomMessageToChatMessage(
        { ...payload, message: trimmedMessage },
        me.id,
        me.fullName,
        roomUser?.emailId,
      )

      setRoomMessages((prev) => ({
        ...prev,
        [targetRoomId]: mergeChatMessages(prev[targetRoomId] ?? [], [mapped]),
      }))

      if (selectedUserIdRef.current !== targetRoomId && !mapped.isOwn) {
        setPersonalRooms((prev) =>
          prev.map((room) =>
            room.id === targetRoomId
              ? { ...room, unreadCount: (room.unreadCount ?? 0) + 1 }
              : room,
          ),
        )
      }
    },
    [],
  )

  const upsertGroupState = useCallback(
    (
      groupData: GroupSummary | GroupDetails,
      connStatus: 'connecting' | 'connected' | 'disconnected' | 'error',
      resetUnread = false,
    ) => {
      const mapped = createGroupChatUser(groupData, connStatus)
      setGroups((prev) => {
        const existing = prev.find((item) => item.id === mapped.id)
        if (!existing) {
          return [mapped, ...prev]
        }

        return prev.map((item) =>
          item.id === mapped.id
            ? {
                ...item,
                ...mapped,
                members: mapped.members ?? item.members,
                groupRole: mapped.groupRole ?? item.groupRole,
                unreadCount: resetUnread ? 0 : item.unreadCount ?? 0,
              }
            : item,
        )
      })
      return mapped
    },
    [],
  )

  const handleIncomingGroupMessage = useCallback(
    (payload: BackendGroupMessage) => {
      if (!payload || !payload.groupId || !payload.message?.trim()) return

      const roomId = createGroupRoomId(payload.groupId)
      const me = currentUserRef.current
      const mapped = mapGroupMessageToChatMessage(payload, me.id, me.fullName)

      setRoomMessages((prev) => ({
        ...prev,
        [roomId]: mergeChatMessages(prev[roomId] ?? [], [mapped]),
      }))

      const knownGroup = groupsRef.current.find((g) => g.id === roomId)
      if (!knownGroup && token) {
        void getGroupByIdApi(payload.groupId, token)
          .then((res) => {
            if (res.data) {
              upsertGroupState(res.data, 'connected')
            }
          })
          .catch(() => {
            // Ignore transient fetch errors on incoming group message.
          })
      }

      if (selectedUserIdRef.current !== roomId && !mapped.isOwn) {
        setGroups((prev) =>
          prev.map((group) =>
            group.id === roomId
              ? { ...group, unreadCount: (group.unreadCount ?? 0) + 1 }
              : group,
          ),
        )
      }
    },
    [token, upsertGroupState],
  )

  const handleReceiveMessage = useCallback(
    (payload: IncomingReceiveMessage) => {
      if (!payload) return
      const mediaUrl = (payload.mediaUrl || payload.fileUrl)?.trim()
      const messageText =
        typeof payload.message === 'string'
          ? payload.message.trim()
          : typeof payload.caption === 'string'
            ? payload.caption.trim()
            : ''
      if (!mediaUrl && !messageText) return

      const targetRoomId =
        payload.roomId?.trim() ||
        payload.roomName?.trim() ||
        (payload.groupId ? createGroupRoomId(payload.groupId) : '') ||
        activeRoomIdRef.current
      if (!targetRoomId) return

      const me = currentUserRef.current
      const isGroupRoom =
        targetRoomId.startsWith('group:') || Boolean(payload.groupId)
      const roomUser = isGroupRoom
        ? groupsRef.current.find((group) => group.id === targetRoomId)
        : personalRoomsRef.current.find((room) => room.id === targetRoomId)

      const mapped = mapReceiveMessageToChatMessage(
        payload,
        me.id,
        me.fullName,
        isGroupRoom ? undefined : roomUser?.emailId,
      )

      setRoomMessages((prev) => ({
        ...prev,
        [targetRoomId]: mergeChatMessages(prev[targetRoomId] ?? [], [mapped]),
      }))

      if (isGroupRoom && payload.groupId && !roomUser && token) {
        void getGroupByIdApi(payload.groupId, token)
          .then((res) => {
            if (res.data) {
              upsertGroupState(res.data, 'connected')
            }
          })
          .catch(() => {
            // Ignore transient fetch errors on incoming group message.
          })
      }

      if (selectedUserIdRef.current !== targetRoomId && !mapped.isOwn) {
        if (isGroupRoom) {
          setGroups((prev) =>
            prev.map((group) =>
              group.id === targetRoomId
                ? { ...group, unreadCount: (group.unreadCount ?? 0) + 1 }
                : group,
            ),
          )
        } else {
          setPersonalRooms((prev) =>
            prev.map((room) =>
              room.id === targetRoomId
                ? { ...room, unreadCount: (room.unreadCount ?? 0) + 1 }
                : room,
            ),
          )
        }
      }
    },
    [token, upsertGroupState],
  )

  const {
    connectionStatus,
    socketError,
    isConnected,
    joinRoom,
    joinRoomAsync,
    leaveRoom,
    sendRoomMessage,
    sendGroupMessage,
    disconnect,
  } = useSocketChat({
    token,
    onRoomMessage: handleIncomingRoomMessage,
    onGroupMessage: handleIncomingGroupMessage,
    onReceiveMessage: handleReceiveMessage,
    onRoomError: setRoomError,
  })

  const ensureGroupSocketJoined = useCallback(
    async (groupId: number): Promise<boolean> => {
      const roomId = createGroupRoomId(groupId)
      if (!isConnected) return false
      if (joinedGroupRoomsRef.current.has(roomId)) return true

      const ack = await joinRoomAsync(roomId)
      if (ack.success) {
        joinedGroupRoomsRef.current.add(roomId)
        return true
      }

      return false
    },
    [isConnected, joinRoomAsync],
  )

  const fetchGroupDetailsAndMessages = useCallback(
    async (groupId: number, page = 1) => {
      if (!token) return
      const roomId = createGroupRoomId(groupId)
      const me = currentUserRef.current

      setGroupDetailsLoading(true)
      setGroupMessagesLoading(true)
      setGroupActionError(null)

      try {
        const [detailsRes, messagesRes] = await Promise.allSettled([
          getGroupByIdApi(groupId, token),
          getGroupMessagesApi(groupId, {
            page,
            limit: GROUP_MESSAGES_PAGE_SIZE,
            token,
          }),
        ])

        if (detailsRes.status === 'fulfilled' && detailsRes.value.data) {
          upsertGroupState(detailsRes.value.data, connectionStatus, page === 1)
        } else if (
          detailsRes.status === 'rejected' &&
          detailsRes.reason instanceof ApiError &&
          (detailsRes.reason.status === 403 || detailsRes.reason.status === 404)
        ) {
          setGroupActionError(detailsRes.reason.message)
        }

        if (messagesRes.status === 'fulfilled') {
          const rows = Array.isArray(messagesRes.value.data)
            ? messagesRes.value.data
            : []
          const mapped = rows.map((row) =>
            mapGroupMessageToChatMessage(row, me.id, me.fullName),
          )
          setRoomMessages((prev) => ({
            ...prev,
            [roomId]: mergeChatMessages(prev[roomId] ?? [], mapped),
          }))
          setGroupPageById((prev) => ({ ...prev, [groupId]: page }))
          setGroupHasMoreById((prev) => ({
            ...prev,
            [groupId]: rows.length >= GROUP_MESSAGES_PAGE_SIZE,
          }))
        } else if (messagesRes.status === 'rejected') {
          setGroupActionError(
            messagesRes.reason instanceof Error
              ? messagesRes.reason.message
              : 'Failed to load group messages.',
          )
        }
      } finally {
        setGroupDetailsLoading(false)
        setGroupMessagesLoading(false)
      }
    },
    [connectionStatus, token, upsertGroupState],
  )

  useEffect(() => {
    savePersistedChatState(storageKey, {
      personalRooms,
      groups,
      roomMessages,
      activeRoomId,
      selectedUserId,
    })
  }, [
    storageKey,
    personalRooms,
    groups,
    roomMessages,
    activeRoomId,
    selectedUserId,
  ])

  // Sync user groups on mount (supports GET / when active, and refreshes persisted groups via GET /:groupId)
  useEffect(() => {
    if (!token) return
    let cancelled = false

    const syncGroups = async () => {
      try {
        const listRes = await getUserGroupsApi(token)
        if (!cancelled && Array.isArray(listRes.data)) {
          for (const group of listRes.data) {
            upsertGroupState(group, 'disconnected')
          }
        }
      } catch {
        // Ignore if GET / returns health response or fails transiently.
      }

      const persistedGroupIds = groupsRef.current
        .map((g) => g.groupId)
        .filter((id): id is number => typeof id === 'number' && id > 0)

      await Promise.all(
        persistedGroupIds.map(async (groupId) => {
          try {
            const detailRes = await getGroupByIdApi(groupId, token)
            if (!cancelled && detailRes.data) {
              upsertGroupState(detailRes.data, 'disconnected')
            }

            const roomId = createGroupRoomId(groupId)
            if (!cancelled && selectedUserIdRef.current === roomId) {
              const msgRes = await getGroupMessagesApi(groupId, {
                page: 1,
                limit: GROUP_MESSAGES_PAGE_SIZE,
                token,
              })
              if (!cancelled) {
                const me = currentUserRef.current
                const rows = Array.isArray(msgRes.data) ? msgRes.data : []
                const mapped = rows.map((row) =>
                  mapGroupMessageToChatMessage(row, me.id, me.fullName),
                )
                setRoomMessages((prev) => ({
                  ...prev,
                  [roomId]: mergeChatMessages(prev[roomId] ?? [], mapped),
                }))
                setGroupPageById((prev) => ({ ...prev, [groupId]: 1 }))
                setGroupHasMoreById((prev) => ({
                  ...prev,
                  [groupId]: rows.length >= GROUP_MESSAGES_PAGE_SIZE,
                }))
              }
            }
          } catch (err) {
            if (
              !cancelled &&
              err instanceof ApiError &&
              (err.status === 403 || err.status === 404)
            ) {
              const roomId = createGroupRoomId(groupId)
              setGroups((prev) => prev.filter((g) => g.id !== roomId))
              if (selectedUserIdRef.current === roomId) {
                setSelectedUserId(null)
                setMobileChatOpen(false)
              }
            }
          }
        }),
      )
    }

    void syncGroups()
    return () => {
      cancelled = true
    }
  }, [token, upsertGroupState])

  const rejoinedConnectionRef = useRef(false)
  useEffect(() => {
    if (!isConnected) {
      rejoinedConnectionRef.current = false
      joinedGroupRoomsRef.current.clear()
      return
    }

    if (rejoinedConnectionRef.current) return
    rejoinedConnectionRef.current = true

    const roomToRejoin = activeRoomIdRef.current
    if (roomToRejoin && roomToRejoin.startsWith('room:')) {
      joinRoom(roomToRejoin)
    }

    for (const group of groupsRef.current) {
      if (group.groupId) {
        void ensureGroupSocketJoined(group.groupId)
      }
    }
  }, [ensureGroupSocketJoined, isConnected, joinRoom])

  const users = useMemo(() => {
    const groupUsers = groups.map((group) => {
      const memberCount = group.members?.length
      const memberLabel =
        memberCount !== undefined
          ? `${memberCount} ${memberCount === 1 ? 'member' : 'members'}`
          : `Group #${group.groupId ?? ''}`
      return {
        ...group,
        emailId: memberLabel,
        status:
          connectionStatus === 'connected'
            ? ('online' as const)
            : ('offline' as const),
        lastSeen:
          connectionStatus === 'connected'
            ? memberLabel
            : 'Socket disconnected',
      }
    })

    const personalUsers = personalRooms.map((room) => {
      const isJoined =
        room.roomId === activeRoomId && connectionStatus === 'connected'
      return {
        ...room,
        status: isJoined
          ? ('online' as const)
          : room.lastSeen === 'Left room'
            ? ('offline' as const)
            : ('away' as const),
      }
    })

    return [...groupUsers, ...personalUsers]
  }, [activeRoomId, connectionStatus, groups, personalRooms])

  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedUserId) ?? null,
    [users, selectedUserId],
  )

  const selectedMessages = selectedUser
    ? (roomMessages[selectedUser.id] ?? [])
    : []

  const handleJoinRoomByEmail = async (emailInput: string): Promise<boolean> => {
    if (joiningRoom) return false

    setRoomError(null)
    const targetEmail = emailInput.trim().toLowerCase()

    if (!isValidEmail(targetEmail)) {
      setRoomError('Please enter a valid user email address.')
      return false
    }

    if (
      currentUser.emailId &&
      isValidEmail(currentUser.emailId) &&
      currentUser.emailId.trim().toLowerCase() === targetEmail
    ) {
      setRoomError('Enter another user email to start a personal room.')
      return false
    }

    if (!isConnected) {
      setRoomError('Socket.IO is not connected yet. Please try again.')
      return false
    }

    setJoiningRoom(true)

    try {
      const verification = await verifyUserByEmailApi(targetEmail, token)
      if (!verification.exists || !verification.user) {
        setRoomError(
          verification.message || 'No user found with that email address.',
        )
        return false
      }

      const verifiedEmail = verification.user.emailId.trim().toLowerCase()
      const roomId = isValidEmail(currentUser.emailId)
        ? createPersonalRoomId(currentUser.emailId, verifiedEmail)
        : verification.roomId ||
          createPersonalRoomId(currentUser.emailId, verifiedEmail)

      if (
        activeRoomIdRef.current &&
        activeRoomIdRef.current !== roomId &&
        activeRoomIdRef.current.startsWith('room:')
      ) {
        leaveRoom(activeRoomIdRef.current)
      }

      const joined = joinRoom(roomId)
      if (!joined) {
        setRoomError('Unable to join the personal room right now.')
        return false
      }

      activeRoomIdRef.current = roomId
      setActiveRoomId(roomId)

      setPersonalRooms((prev) => {
        const existing = prev.find((item) => item.id === roomId)
        const roomEntry = createPersonalRoomUser(
          verifiedEmail,
          roomId,
          connectionStatus,
          verification.user,
        )
        if (existing) {
          return prev.map((item) =>
            item.id === roomId ? { ...roomEntry, unreadCount: 0 } : item,
          )
        }
        return [roomEntry, ...prev]
      })

      setSelectedUserId(roomId)
      setMobileChatOpen(true)
      return true
    } catch (err) {
      setRoomError(
        err instanceof Error
          ? err.message
          : 'Unable to verify user email right now.',
      )
      return false
    } finally {
      setJoiningRoom(false)
    }
  }

  const handleCreateGroup = async (
    name: string,
    memberIds: number[],
  ): Promise<boolean> => {
    if (creatingGroup) return false
    setGroupModalError(null)
    setCreatingGroup(true)

    try {
      const created = await createGroupApi({ name, memberIds }, token)
      const createdGroup = created.data
      const roomId = createdGroup.roomName || createGroupRoomId(createdGroup.id)

      let groupEntry: ChatUser
      try {
        const details = await getGroupByIdApi(createdGroup.id, token)
        groupEntry = upsertGroupState(details.data, connectionStatus, true)
      } catch {
        groupEntry = upsertGroupState(
          { ...createdGroup, role: 'admin' },
          connectionStatus,
          true,
        )
      }

      if (
        activeRoomIdRef.current &&
        activeRoomIdRef.current.startsWith('room:')
      ) {
        leaveRoom(activeRoomIdRef.current)
      }

      activeRoomIdRef.current = roomId
      setActiveRoomId(roomId)
      setSelectedUserId(groupEntry.id)
      setMobileChatOpen(true)
      setGroupHasMoreById((prev) => ({ ...prev, [createdGroup.id]: false }))

      if (isConnected) {
        await ensureGroupSocketJoined(createdGroup.id)
      }

      return true
    } catch (err) {
      setGroupModalError(
        err instanceof Error ? err.message : 'Unable to create group.',
      )
      return false
    } finally {
      setCreatingGroup(false)
    }
  }

  const handleOpenGroupById = async (groupId: number): Promise<boolean> => {
    if (openingGroup) return false
    setGroupModalError(null)
    setRoomError(null)
    setOpeningGroup(true)

    try {
      const details = await getGroupByIdApi(groupId, token)
      const groupEntry = upsertGroupState(details.data, connectionStatus, true)
      const roomId = groupEntry.roomId ?? createGroupRoomId(groupId)

      if (
        activeRoomIdRef.current &&
        activeRoomIdRef.current !== roomId &&
        activeRoomIdRef.current.startsWith('room:')
      ) {
        leaveRoom(activeRoomIdRef.current)
      }

      activeRoomIdRef.current = roomId
      setActiveRoomId(roomId)
      setSelectedUserId(groupEntry.id)
      setMobileChatOpen(true)

      if (isConnected) {
        await ensureGroupSocketJoined(groupId)
      }

      await fetchGroupDetailsAndMessages(groupId, 1)
      return true
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to open group.'
      setGroupModalError(message)
      setRoomError(message)
      return false
    } finally {
      setOpeningGroup(false)
    }
  }

  const handleLeavePersonalRoom = (roomId: string) => {
    leaveRoom(roomId)
    if (activeRoomIdRef.current === roomId) {
      activeRoomIdRef.current = null
      setActiveRoomId(null)
    }

    setPersonalRooms((prev) =>
      prev.map((room) =>
        room.id === roomId
          ? { ...room, status: 'offline', lastSeen: 'Left room' }
          : room,
      ),
    )

    if (selectedUserIdRef.current === roomId) {
      setSelectedUserId(null)
      setMobileChatOpen(false)
    }
  }

  const handleSelectUser = (user: ChatUser) => {
    setRoomError(null)
    setSendError(null)
    setGroupActionError(null)
    setSelectedUserId(user.id)
    setMobileChatOpen(true)

    const roomId = user.roomId ?? user.id
    if (
      activeRoomIdRef.current &&
      activeRoomIdRef.current !== roomId &&
      activeRoomIdRef.current.startsWith('room:')
    ) {
      leaveRoom(activeRoomIdRef.current)
    }

    if (user.isGroup && user.groupId) {
      activeRoomIdRef.current = roomId
      setActiveRoomId(roomId)
      setGroups((prev) =>
        prev.map((item) =>
          item.id === user.id ? { ...item, unreadCount: 0 } : item,
        ),
      )

      if (isConnected) {
        void ensureGroupSocketJoined(user.groupId)
      }
      void fetchGroupDetailsAndMessages(user.groupId, 1)
      return
    }

    if (activeRoomIdRef.current !== roomId && isConnected) {
      joinRoom(roomId)
      activeRoomIdRef.current = roomId
      setActiveRoomId(roomId)
    }

    setPersonalRooms((prev) =>
      prev.map((item) =>
        item.id === user.id
          ? {
              ...item,
              unreadCount: 0,
              lastSeen: isConnected
                ? 'Joined personal room'
                : 'Socket disconnected',
            }
          : item,
      ),
    )
  }

  const handleLoadOlderGroupMessages = async () => {
    if (!selectedUser?.isGroup || !selectedUser.groupId || groupMessagesLoading) {
      return
    }
    const nextPage = (groupPageById[selectedUser.groupId] ?? 1) + 1
    await fetchGroupDetailsAndMessages(selectedUser.groupId, nextPage)
  }

  const handleAddGroupMember = async (
    groupId: number,
    emailId: string,
  ): Promise<boolean> => {
    setGroupActionError(null)
    setAddingGroupMember(true)

    try {
      const res = await addGroupMemberApi(groupId, { emailId }, token)
      const addedMember = res.data
      const roomId = createGroupRoomId(groupId)

      setGroups((prev) =>
        prev.map((group) => {
          if (group.id !== roomId) return group
          const existingMembers = group.members ?? []
          const nextMembers = existingMembers.some((m) => m.id === addedMember.id)
            ? existingMembers
            : [...existingMembers, addedMember]
          return {
            ...group,
            members: nextMembers,
          }
        }),
      )

      return true
    } catch (err) {
      setGroupActionError(
        err instanceof Error ? err.message : 'Failed to add member.',
      )
      return false
    } finally {
      setAddingGroupMember(false)
    }
  }

  const handleRemoveGroupMember = async (
    groupId: number,
    userId: number,
  ): Promise<boolean> => {
    setGroupActionError(null)
    setRemovingGroupMemberId(userId)

    try {
      await removeGroupMemberApi(groupId, userId, token)
      const roomId = createGroupRoomId(groupId)

      setGroups((prev) =>
        prev.map((group) => {
          if (group.id !== roomId) return group
          return {
            ...group,
            members: (group.members ?? []).filter((m) => m.id !== userId),
          }
        }),
      )

      return true
    } catch (err) {
      setGroupActionError(
        err instanceof Error ? err.message : 'Failed to remove member.',
      )
      return false
    } finally {
      setRemovingGroupMemberId(null)
    }
  }

  const handleLeaveGroup = async (groupId: number): Promise<boolean> => {
    const myId = Number(currentUser.id)
    if (!Number.isInteger(myId) || myId <= 0) {
      setGroupActionError('Unable to determine current user ID.')
      return false
    }

    setGroupActionError(null)
    setLeavingGroup(true)

    try {
      await removeGroupMemberApi(groupId, myId, token)
      const roomId = createGroupRoomId(groupId)
      leaveRoom(roomId)
      joinedGroupRoomsRef.current.delete(roomId)

      setGroups((prev) => prev.filter((group) => group.id !== roomId))
      if (activeRoomIdRef.current === roomId) {
        activeRoomIdRef.current = null
        setActiveRoomId(null)
      }
      if (selectedUserIdRef.current === roomId) {
        setSelectedUserId(null)
        setMobileChatOpen(false)
      }
      return true
    } catch (err) {
      setGroupActionError(
        err instanceof Error ? err.message : 'Failed to leave group.',
      )
      return false
    } finally {
      setLeavingGroup(false)
    }
  }

  const handleDeleteGroup = async (groupId: number): Promise<boolean> => {
    setGroupActionError(null)
    setDeletingGroup(true)

    try {
      await deleteGroupApi(groupId, token)
      const roomId = createGroupRoomId(groupId)
      leaveRoom(roomId)
      joinedGroupRoomsRef.current.delete(roomId)

      setGroups((prev) => prev.filter((group) => group.id !== roomId))
      setRoomMessages((prev) => {
        const next = { ...prev }
        delete next[roomId]
        return next
      })
      if (activeRoomIdRef.current === roomId) {
        activeRoomIdRef.current = null
        setActiveRoomId(null)
      }
      if (selectedUserIdRef.current === roomId) {
        setSelectedUserId(null)
        setMobileChatOpen(false)
      }
      return true
    } catch (err) {
      setGroupActionError(
        err instanceof Error ? err.message : 'Failed to delete group.',
      )
      return false
    } finally {
      setDeletingGroup(false)
    }
  }

  const handleSendMessage = async (
    text: string,
    file?: File | null,
  ): Promise<boolean> => {
    if (!selectedUser) return false

    setSendError(null)
    setSendingMessage(true)

    try {
      const roomId = selectedUser.roomId ?? selectedUser.id
      const trimmedCaption = text.trim()

      if (!trimmedCaption && !file) {
        return false
      }

      if (!isConnected) {
        throw new Error('Socket is not connected.')
      }

      if (file) {
        if (selectedUser.isGroup && selectedUser.groupId) {
          const joined = await ensureGroupSocketJoined(selectedUser.groupId)
          if (!joined) {
            throw new Error('Unable to join the group room.')
          }
        } else if (activeRoomIdRef.current !== roomId) {
          const ack = await joinRoomAsync(roomId)
          if (!ack.success) {
            throw new Error(ack.message || 'Unable to join the personal room.')
          }
          activeRoomIdRef.current = roomId
          setActiveRoomId(roomId)
        }

        setUploadingFile(true)
        setUploadProgress(0)
        const uploaded = await uploadFileApi(file, {
          roomId,
          sender: currentUser,
          message: trimmedCaption,
          token,
          onUploadProgress: setUploadProgress,
        })
        setUploadingFile(false)
        setUploadProgress(null)

        const uploadedPayload: IncomingReceiveMessage = uploaded.data ?? {
          roomId,
          groupId: selectedUser.groupId,
          mediaUrl: uploaded.mediaUrl || uploaded.url,
          fileUrl: uploaded.url,
          fileName: uploaded.fileName,
          fileType: uploaded.fileType,
          message: trimmedCaption,
          senderId: currentUser.id,
          senderName: currentUser.fullName,
          senderEmail: currentUser.emailId,
          createdAt: new Date().toISOString(),
        }

        const mapped = mapReceiveMessageToChatMessage(
          uploadedPayload,
          currentUser.id,
          currentUser.fullName,
        )

        setRoomMessages((prev) => ({
          ...prev,
          [roomId]: mergeChatMessages(prev[roomId] ?? [], [mapped]),
        }))
        return true
      }

      const messageText = trimmedCaption

      if (!messageText) {
        return false
      }

      if (messageText.length > 2000) {
        throw new Error('Message exceeds the 2000-character limit.')
      }

      if (selectedUser.isGroup && selectedUser.groupId) {
        const joined = await ensureGroupSocketJoined(selectedUser.groupId)
        if (!joined) {
          throw new Error('Unable to join the group room.')
        }

        const savedMessage = await sendGroupMessage(
          selectedUser.groupId,
          messageText,
        )
        const mapped = mapGroupMessageToChatMessage(
          savedMessage,
          currentUser.id,
          currentUser.fullName,
        )

        setRoomMessages((prev) => ({
          ...prev,
          [roomId]: mergeChatMessages(prev[roomId] ?? [], [mapped]),
        }))
        return true
      }

      if (activeRoomIdRef.current !== roomId) {
        joinRoom(roomId)
        activeRoomIdRef.current = roomId
        setActiveRoomId(roomId)
      }

      pendingRoomEchoesRef.current.push({
        roomId,
        text: messageText,
        createdAt: Date.now(),
      })

      sendRoomMessage(roomId, messageText)

      const ownMessage = mapRoomMessageToChatMessage(
        {
          userId: currentUser.id ?? 'me',
          fullName: currentUser.fullName,
          roomName: roomId,
          message: messageText,
          createdAt: new Date().toISOString(),
        },
        currentUser.id ?? 'me',
        currentUser.fullName,
      )

      setRoomMessages((prev) => ({
        ...prev,
        [roomId]: mergeChatMessages(prev[roomId] ?? [], [ownMessage]),
      }))
      return true
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : 'Failed to send message.',
      )
      return false
    } finally {
      setUploadingFile(false)
      setUploadProgress(null)
      setSendingMessage(false)
    }
  }

  const handleLogout = () => {
    if (activeRoomIdRef.current) {
      leaveRoom(activeRoomIdRef.current)
      activeRoomIdRef.current = null
    }
    for (const roomId of joinedGroupRoomsRef.current) {
      leaveRoom(roomId)
    }
    joinedGroupRoomsRef.current.clear()
    disconnect()
    clearAuthSession()
    navigate('/login', { replace: true })
  }

  return (
    <main className="chat-shell-page">
      <div
        className={`chat-shell-card ${
          mobileChatOpen ? 'chat-shell-card--chat-open' : ''
        }`.trim()}
      >
        <UserSidebar
          users={users}
          messagesByUser={roomMessages}
          selectedUserId={selectedUserId}
          currentUser={currentUser}
          connectionStatus={connectionStatus}
          roomError={roomError}
          joiningRoom={joiningRoom}
          onSelectUser={handleSelectUser}
          onJoinRoomByEmail={handleJoinRoomByEmail}
          onOpenGroupById={handleOpenGroupById}
          onOpenCreateGroup={() => {
            setGroupModalError(null)
            setCreateGroupModalOpen(true)
          }}
          onClearRoomError={() => setRoomError(null)}
          onLogout={handleLogout}
        />

        <ChatWindow
          key={selectedUser?.id ?? 'empty'}
          selectedUser={selectedUser}
          messages={selectedMessages}
          currentUserId={currentUser.id}
          connectionStatus={connectionStatus}
          sendingMessage={sendingMessage}
          uploadingFile={uploadingFile}
          uploadProgress={uploadProgress}
          loadingMessages={groupMessagesLoading}
          hasMoreMessages={
            selectedUser?.groupId
              ? Boolean(groupHasMoreById[selectedUser.groupId])
              : false
          }
          sendError={sendError}
          socketError={socketError}
          groupDetailsLoading={groupDetailsLoading}
          addingGroupMember={addingGroupMember}
          removingGroupMemberId={removingGroupMemberId}
          leavingGroup={leavingGroup}
          deletingGroup={deletingGroup}
          groupActionError={groupActionError}
          onClearGroupActionError={() => setGroupActionError(null)}
          onSendMessage={handleSendMessage}
          onLoadOlderMessages={handleLoadOlderGroupMessages}
          onLeaveRoom={handleLeavePersonalRoom}
          onRefreshGroup={(groupId) =>
            void fetchGroupDetailsAndMessages(groupId, 1)
          }
          onAddGroupMember={handleAddGroupMember}
          onRemoveGroupMember={handleRemoveGroupMember}
          onLeaveGroup={handleLeaveGroup}
          onDeleteGroup={handleDeleteGroup}
          onDismissSendError={() => setSendError(null)}
          onBack={() => setMobileChatOpen(false)}
        />
      </div>

      <CreateGroupModal
        isOpen={createGroupModalOpen}
        token={token}
        currentUserEmail={currentUser.emailId}
        creating={creatingGroup}
        opening={openingGroup}
        serverError={groupModalError}
        onClearServerError={() => setGroupModalError(null)}
        onClose={() => setCreateGroupModalOpen(false)}
        onCreateGroup={handleCreateGroup}
        onOpenGroupById={handleOpenGroupById}
      />
    </main>
  )
}
