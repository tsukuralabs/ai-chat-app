import { useCallback, useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import {
  addGroupMemberApi,
  ApiError,
  createGroupApi,
  deleteGroupApi,
  getGroupByIdApi,
  getGroupMessagesApi,
  getUserGroupsApi,
  removeGroupMemberApi,
} from '../api/chatApi'
import type {
  AuthUserSummary,
  ChatMessage,
  ChatUser,
  GroupDetails,
  GroupSummary,
  SocketConnectionStatus,
  SocketJoinRoomAck,
} from '../types/chat'
import {
  createGroupRoomId,
  mapGroupMessageToChatMessage,
  mergeChatMessages,
} from '../utils/chat'

const GROUP_MESSAGES_PAGE_SIZE = 50

/**
 * Keeps a ref synchronized with the latest render value so callbacks and effects
 * can read fresh state without manual useRef + useEffect boilerplate.
 */
export function useLatest<T>(value: T) {
  const ref = useRef(value)
  useEffect(() => {
    ref.current = value
  })
  return ref
}

export interface UseGroupManagementOptions {
  token: string | null
  currentUserRef: { current: AuthUserSummary }
  isConnected: boolean
  connectionStatus: SocketConnectionStatus
  joinRoomAsync: (roomName: string) => Promise<SocketJoinRoomAck>
  leaveRoom: (roomName: string) => void
  groups: ChatUser[]
  groupsRef: { current: ChatUser[] }
  activeRoomIdRef: { current: string | null }
  selectedUserIdRef: { current: string | null }
  setGroups: Dispatch<SetStateAction<ChatUser[]>>
  setRoomMessages: Dispatch<SetStateAction<Record<string, ChatMessage[]>>>
  setActiveRoomId: Dispatch<SetStateAction<string | null>>
  setSelectedUserId: Dispatch<SetStateAction<string | null>>
  setMobileChatOpen: Dispatch<SetStateAction<boolean>>
  setRoomError: Dispatch<SetStateAction<string | null>>
  upsertGroupState: (
    groupData: GroupSummary | GroupDetails,
    connStatus: SocketConnectionStatus,
    resetUnread?: boolean,
  ) => ChatUser
}

/**
 * Manages group synchronization, socket room membership, message pagination,
 * group modal flows, and member/group CRUD actions.
 */
export function useGroupManagement({
  token,
  currentUserRef,
  isConnected,
  connectionStatus,
  joinRoomAsync,
  leaveRoom,
  groups,
  groupsRef,
  activeRoomIdRef,
  selectedUserIdRef,
  setGroups,
  setRoomMessages,
  setActiveRoomId,
  setSelectedUserId,
  setMobileChatOpen,
  setRoomError,
  upsertGroupState,
}: UseGroupManagementOptions) {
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

  const joinedGroupRoomsRef = useRef<Set<string>>(new Set())
  const pendingGroupJoinsRef = useRef<Map<string, Promise<boolean>>>(new Map())
  const failedGroupJoinsRef = useRef<Set<string>>(new Set())
  const isConnectedRef = useLatest(isConnected)
  const connectionStatusRef = useLatest(connectionStatus)

  const ensureGroupSocketJoined = useCallback(
    async (groupId: number): Promise<boolean> => {
      const roomId = createGroupRoomId(groupId)
      if (!isConnectedRef.current) return false
      if (joinedGroupRoomsRef.current.has(roomId)) return true

      const existingJoin = pendingGroupJoinsRef.current.get(roomId)
      if (existingJoin) return existingJoin

      const joinPromise = joinRoomAsync(roomId)
        .then((ack) => {
          if (ack.success) {
            joinedGroupRoomsRef.current.add(roomId)
            failedGroupJoinsRef.current.delete(roomId)
            return true
          }
          failedGroupJoinsRef.current.add(roomId)
          return false
        })
        .catch(() => {
          failedGroupJoinsRef.current.add(roomId)
          return false
        })
        .finally(() => {
          pendingGroupJoinsRef.current.delete(roomId)
        })

      pendingGroupJoinsRef.current.set(roomId, joinPromise)
      return joinPromise
    },
    [isConnectedRef, joinRoomAsync],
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
          upsertGroupState(
            detailsRes.value.data,
            connectionStatusRef.current,
            page === 1,
          )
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
    [
      connectionStatusRef,
      currentUserRef,
      setRoomMessages,
      token,
      upsertGroupState,
    ],
  )

  // Sync user groups on mount and ensure fetched groups join their socket rooms.
  useEffect(() => {
    if (!token) return
    let cancelled = false

    const syncGroups = async () => {
      const knownGroupIds = new Set(
        groupsRef.current
          .map((g) => g.groupId)
          .filter((id): id is number => typeof id === 'number' && id > 0),
      )

      try {
        const listRes = await getUserGroupsApi(token)
        if (!cancelled && Array.isArray(listRes.data)) {
          const status = connectionStatusRef.current
          for (const group of listRes.data) {
            knownGroupIds.add(group.id)
            upsertGroupState(group, status)
            if (isConnectedRef.current) {
              void ensureGroupSocketJoined(group.id)
            }
          }
        }
      } catch {
        // Ignore if GET / returns health response or fails transiently.
      }

      await Promise.all(
        Array.from(knownGroupIds).map(async (groupId) => {
          try {
            const detailRes = await getGroupByIdApi(groupId, token)
            if (!cancelled && detailRes.data) {
              upsertGroupState(detailRes.data, connectionStatusRef.current)
              if (isConnectedRef.current) {
                void ensureGroupSocketJoined(groupId)
              }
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
  }, [
    connectionStatusRef,
    currentUserRef,
    ensureGroupSocketJoined,
    groupsRef,
    isConnectedRef,
    selectedUserIdRef,
    setGroups,
    setMobileChatOpen,
    setRoomMessages,
    setSelectedUserId,
    token,
    upsertGroupState,
  ])

  // Clear joined group cache on disconnect and join any unjoined groups when connected.
  useEffect(() => {
    if (!isConnected) {
      joinedGroupRoomsRef.current.clear()
      pendingGroupJoinsRef.current.clear()
      failedGroupJoinsRef.current.clear()
      return
    }

    for (const group of groups) {
      if (!group.groupId) continue
      const roomId = createGroupRoomId(group.groupId)
      if (
        joinedGroupRoomsRef.current.has(roomId) ||
        pendingGroupJoinsRef.current.has(roomId) ||
        failedGroupJoinsRef.current.has(roomId)
      ) {
        continue
      }
      void ensureGroupSocketJoined(group.groupId)
    }
  }, [ensureGroupSocketJoined, groups, isConnected])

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

  const handleLoadOlderGroupMessages = async (selectedUser: ChatUser | null) => {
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
    const me = currentUserRef.current
    const myId = Number(me.id)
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

  const leaveAllJoinedGroups = useCallback(() => {
    for (const roomId of joinedGroupRoomsRef.current) {
      leaveRoom(roomId)
    }
    joinedGroupRoomsRef.current.clear()
    pendingGroupJoinsRef.current.clear()
    failedGroupJoinsRef.current.clear()
  }, [leaveRoom])

  return {
    createGroupModalOpen,
    setCreateGroupModalOpen,
    creatingGroup,
    openingGroup,
    groupModalError,
    setGroupModalError,
    groupDetailsLoading,
    groupMessagesLoading,
    groupHasMoreById,
    addingGroupMember,
    removingGroupMemberId,
    leavingGroup,
    deletingGroup,
    groupActionError,
    setGroupActionError,
    ensureGroupSocketJoined,
    fetchGroupDetailsAndMessages,
    handleCreateGroup,
    handleOpenGroupById,
    handleLoadOlderGroupMessages,
    handleAddGroupMember,
    handleRemoveGroupMember,
    handleLeaveGroup,
    handleDeleteGroup,
    leaveAllJoinedGroups,
  }
}
