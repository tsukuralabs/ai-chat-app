import { useCallback, useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import {
  getGroupByIdApi,
  uploadFileDirectToS3Api,
  verifyUserByEmailApi,
} from '../api/chatApi'
import type {
  AuthUserSummary,
  BackendGroupMessage,
  ChatMessage,
  ChatUser,
  GroupDetails,
  GroupSummary,
  IncomingReceiveMessage,
  IncomingRoomMessage,
  SocketConnectionStatus,
  SocketJoinRoomAck,
} from '../types/chat'
import {
  createGroupRoomId,
  createPersonalRoomId,
  createPersonalRoomUser,
  formatMessageTime,
  isValidEmail,
  mapGroupMessageToChatMessage,
  mapReceiveMessageToChatMessage,
  mapRoomMessageToChatMessage,
  mergeChatMessages,
} from '../utils/chat'

const ROOM_ECHO_TTL_MS = 15000

export interface PendingRoomEcho {
  clientMessageId: string
  roomId: string
  text: string
  createdAt: number
}

function generateClientMessageId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export interface UseIncomingSocketMessagesOptions {
  token: string | null
  currentUserRef: { current: AuthUserSummary }
  personalRoomsRef: { current: ChatUser[] }
  groupsRef: { current: ChatUser[] }
  selectedUserIdRef: { current: string | null }
  activeRoomIdRef: { current: string | null }
  activePersonalRoomIdRef: { current: string | null }
  pendingRoomEchoesRef: { current: PendingRoomEcho[] }
  setPersonalRooms: Dispatch<SetStateAction<ChatUser[]>>
  setGroups: Dispatch<SetStateAction<ChatUser[]>>
  setRoomMessages: Dispatch<SetStateAction<Record<string, ChatMessage[]>>>
  upsertGroupState: (
    groupData: GroupSummary | GroupDetails,
    connStatus: SocketConnectionStatus,
    resetUnread?: boolean,
  ) => ChatUser
}

/**
 * Provides stable socket event handlers for personal room messages, group messages,
 * and media broadcasts, including clientMessageId/sender-verified echo deduplication.
 */
export function useIncomingSocketMessages({
  token,
  currentUserRef,
  personalRoomsRef,
  groupsRef,
  selectedUserIdRef,
  activeRoomIdRef,
  activePersonalRoomIdRef,
  pendingRoomEchoesRef,
  setPersonalRooms,
  setGroups,
  setRoomMessages,
  upsertGroupState,
}: UseIncomingSocketMessagesOptions) {
  const handleIncomingRoomMessage = useCallback(
    (payload: IncomingRoomMessage) => {
      const trimmedMessage =
        typeof payload.message === 'string' ? payload.message.trim() : ''
      const hasMedia = Boolean(
        payload.mediaUrl ||
          payload.fileUrl ||
          (payload.attachments && payload.attachments.length > 0),
      )
      if (!trimmedMessage && !hasMedia) return

      const targetRoomId =
        payload.roomName?.trim() || activePersonalRoomIdRef.current
      if (!targetRoomId) return

      const now = Date.now()
      pendingRoomEchoesRef.current = pendingRoomEchoesRef.current.filter(
        (entry) => now - entry.createdAt < ROOM_ECHO_TTL_MS,
      )

      const me = currentUserRef.current
      const incomingClientMessageId =
        'clientMessageId' in payload &&
          typeof payload.clientMessageId === 'string'
          ? payload.clientMessageId
          : undefined

      if (incomingClientMessageId) {
        const echoIdx = pendingRoomEchoesRef.current.findIndex(
          (entry) => entry.clientMessageId === incomingClientMessageId,
        )
        if (echoIdx !== -1) {
          pendingRoomEchoesRef.current.splice(echoIdx, 1)
          return
        }
      } else {
        // Verify sender identity before swallowing an echo so identical texts from others render.
        const matchesUserId =
          payload.userId !== undefined &&
          me.id !== undefined &&
          String(payload.userId) === String(me.id)
        const incomingSender = (payload.username ?? payload.fullName)
          ?.trim()
          .toLowerCase()
        const myIdentifiers = [me.fullName, me.emailId]
          .filter(
            (value): value is string =>
              typeof value === 'string' && value.trim().length > 0,
          )
          .map((value) => value.trim().toLowerCase())
        const senderMatchesMe =
          matchesUserId ||
          (payload.userId === undefined &&
            (!incomingSender ||
              myIdentifiers.length === 0 ||
              myIdentifiers.includes(incomingSender)))

        if (senderMatchesMe) {
          const echoIdx = pendingRoomEchoesRef.current.findIndex(
            (entry) =>
              entry.roomId === targetRoomId && entry.text === trimmedMessage,
          )
          if (echoIdx !== -1) {
            pendingRoomEchoesRef.current.splice(echoIdx, 1)
            return
          }
        }
      }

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
    [
      activePersonalRoomIdRef,
      currentUserRef,
      pendingRoomEchoesRef,
      personalRoomsRef,
      selectedUserIdRef,
      setPersonalRooms,
      setRoomMessages,
    ],
  )

  const handleIncomingGroupMessage = useCallback(
    (payload: BackendGroupMessage) => {
      const hasMedia = Boolean(
        payload?.mediaUrl ||
          payload?.fileUrl ||
          (payload?.attachments && payload.attachments.length > 0),
      )
      if (!payload || !payload.groupId || (!payload.message?.trim() && !hasMedia)) {
        return
      }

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
    [
      currentUserRef,
      groupsRef,
      selectedUserIdRef,
      setGroups,
      setRoomMessages,
      token,
      upsertGroupState,
    ],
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
    [
      activeRoomIdRef,
      currentUserRef,
      groupsRef,
      personalRoomsRef,
      selectedUserIdRef,
      setGroups,
      setPersonalRooms,
      setRoomMessages,
      token,
      upsertGroupState,
    ],
  )

  return {
    handleIncomingRoomMessage,
    handleIncomingGroupMessage,
    handleReceiveMessage,
  }
}

export interface PendingFileUploadEntry {
  tempId: string
  roomId: string
  selectedUser: ChatUser
  file: File
  caption: string
  localPreviewUrl: string
  inFlight: boolean
}

export interface UseRoomMessagingOptions {
  token: string | null
  currentUser: AuthUserSummary
  currentUserRef: { current: AuthUserSummary }
  isConnected: boolean
  connectionStatus: SocketConnectionStatus
  joinRoom: (roomName: string) => boolean
  joinRoomAsync: (roomName: string) => Promise<SocketJoinRoomAck>
  leaveRoom: (roomName: string) => void
  sendRoomMessage: (
    roomName: string,
    message: string,
    options?: { attachmentId?: string; clientMessageId?: string },
  ) => Promise<IncomingRoomMessage | void>
  sendGroupMessage: (
    groupId: number,
    message: string,
    attachmentId?: string,
  ) => Promise<BackendGroupMessage>
  ensureGroupSocketJoined: (groupId: number) => Promise<boolean>
  personalRoomsRef: { current: ChatUser[] }
  activeRoomIdRef: { current: string | null }
  activePersonalRoomIdRef: { current: string | null }
  selectedUserIdRef: { current: string | null }
  pendingRoomEchoesRef: { current: PendingRoomEcho[] }
  setPersonalRooms: Dispatch<SetStateAction<ChatUser[]>>
  setRoomMessages: Dispatch<SetStateAction<Record<string, ChatMessage[]>>>
  setActiveRoomId: Dispatch<SetStateAction<string | null>>
  setActivePersonalRoomId: Dispatch<SetStateAction<string | null>>
  setSelectedUserId: Dispatch<SetStateAction<string | null>>
  setMobileChatOpen: Dispatch<SetStateAction<boolean>>
  setRoomError: Dispatch<SetStateAction<string | null>>
}

/**
 * Manages personal room join/leave flows, socket reconnect rejoin,
 * text messaging, and S3 file uploads.
 */
export function useRoomMessaging({
  token,
  currentUser,
  currentUserRef,
  isConnected,
  connectionStatus,
  joinRoom,
  joinRoomAsync,
  leaveRoom,
  sendRoomMessage,
  sendGroupMessage,
  ensureGroupSocketJoined,
  personalRoomsRef,
  activeRoomIdRef,
  activePersonalRoomIdRef,
  selectedUserIdRef,
  pendingRoomEchoesRef,
  setPersonalRooms,
  setRoomMessages,
  setActiveRoomId,
  setActivePersonalRoomId,
  setSelectedUserId,
  setMobileChatOpen,
  setRoomError,
}: UseRoomMessagingOptions) {
  const [joiningRoom, setJoiningRoom] = useState(false)
  const [sendingMessage, setSendingMessage] = useState(false)
  const [uploadingFile, setUploadingFile] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)
  const pendingFileUploadsRef = useRef<Map<string, PendingFileUploadEntry>>(
    new Map(),
  )

  useEffect(() => {
    const uploadsMap = pendingFileUploadsRef.current
    return () => {
      for (const entry of uploadsMap.values()) {
        URL.revokeObjectURL(entry.localPreviewUrl)
      }
      uploadsMap.clear()
    }
  }, [])

  const updateOptimisticMessage = useCallback(
    (
      roomId: string,
      tempId: string,
      updater: (msg: ChatMessage) => ChatMessage,
    ) => {
      setRoomMessages((prev) => {
        const list = prev[roomId]
        if (!list) return prev
        return {
          ...prev,
          [roomId]: list.map((msg) => (msg.id === tempId ? updater(msg) : msg)),
        }
      })
    },
    [setRoomMessages],
  )

  const syncUploadCountState = useCallback(() => {
    const activeEntries = Array.from(pendingFileUploadsRef.current.values()).filter(
      (entry) => entry.inFlight,
    )
    setUploadingFile(activeEntries.length > 0)
    if (activeEntries.length === 0) {
      setUploadProgress(null)
    }
  }, [])

  const ensurePersonalRoomJoined = useCallback(
    async (roomId: string) => {
      const existingPersonal = personalRoomsRef.current.find(
        (room) => room.id === roomId,
      )
      const needsJoin =
        activePersonalRoomIdRef.current !== roomId ||
        existingPersonal?.lastSeen === 'Left room'
      if (!needsJoin) return

      if (
        activePersonalRoomIdRef.current &&
        activePersonalRoomIdRef.current !== roomId
      ) {
        leaveRoom(activePersonalRoomIdRef.current)
      }
      const ack = await joinRoomAsync(roomId)
      if (!ack.success) {
        throw new Error(ack.message || 'Unable to join the personal room.')
      }
      setActivePersonalRoomId(roomId)
      setActiveRoomId(roomId)
    },
    [
      activePersonalRoomIdRef,
      joinRoomAsync,
      leaveRoom,
      personalRoomsRef,
      setActivePersonalRoomId,
      setActiveRoomId,
    ],
  )

  const replaceOptimisticMessage = useCallback(
    (roomId: string, tempId: string, confirmedMsg: ChatMessage) => {
      setRoomMessages((prev) => {
        const withoutTemp = (prev[roomId] ?? []).filter(
          (msg) => msg.id !== tempId,
        )
        return {
          ...prev,
          [roomId]: mergeChatMessages(withoutTemp, [confirmedMsg]),
        }
      })
    },
    [setRoomMessages],
  )

  const executeAttachmentUpload = useCallback(
    async (tempId: string) => {
      const entry = pendingFileUploadsRef.current.get(tempId)
      if (!entry || entry.inFlight) return

      entry.inFlight = true
      syncUploadCountState()
      updateOptimisticMessage(entry.roomId, tempId, (msg) => ({
        ...msg,
        uploadState: 'uploading',
        uploadProgress: 0,
        uploadAttempt: 0,
        uploadError: undefined,
      }))

      try {
        const isGroup = Boolean(
          entry.selectedUser.isGroup && entry.selectedUser.groupId,
        )

        const { attachmentId } = await uploadFileDirectToS3Api(entry.file, {
          groupId: isGroup ? entry.selectedUser.groupId : undefined,
          roomId: entry.roomId,
          token,
          onUploadProgress: (percent) => {
            setUploadProgress(percent)
            updateOptimisticMessage(entry.roomId, tempId, (msg) => ({
              ...msg,
              uploadState:
                msg.uploadState === 'retrying' ? 'retrying' : 'uploading',
              uploadProgress: percent,
            }))
          },
          onRetry: (attempt) => {
            setUploadProgress(0)
            updateOptimisticMessage(entry.roomId, tempId, (msg) => ({
              ...msg,
              uploadState: 'retrying',
              uploadAttempt: attempt,
              uploadProgress: 0,
            }))
          },
        })

        const me = currentUserRef.current

        if (isGroup && entry.selectedUser.groupId) {
          const joined = await ensureGroupSocketJoined(
            entry.selectedUser.groupId,
          )
          if (!joined) {
            throw new Error('Unable to join the group room.')
          }

          const savedMessage = await sendGroupMessage(
            entry.selectedUser.groupId,
            entry.caption,
            attachmentId,
          )
          const confirmedMsg = mapGroupMessageToChatMessage(
            savedMessage,
            me.id,
            me.fullName,
          )
          replaceOptimisticMessage(entry.roomId, tempId, confirmedMsg)
        } else {
          await ensurePersonalRoomJoined(entry.roomId)

          const clientMessageId = generateClientMessageId()
          pendingRoomEchoesRef.current.push({
            clientMessageId,
            roomId: entry.roomId,
            text: entry.caption,
            createdAt: Date.now(),
          })

          let ackMessage: IncomingRoomMessage | void
          try {
            ackMessage = await sendRoomMessage(entry.roomId, entry.caption, {
              attachmentId,
              clientMessageId,
            })
          } catch (socketErr) {
            pendingRoomEchoesRef.current = pendingRoomEchoesRef.current.filter(
              (echo) => echo.clientMessageId !== clientMessageId,
            )
            throw socketErr
          }

          if (!ackMessage) {
            pendingRoomEchoesRef.current = pendingRoomEchoesRef.current.filter(
              (echo) => echo.clientMessageId !== clientMessageId,
            )
            throw new Error('Server did not acknowledge the attachment message.')
          }

          const confirmedMsg = mapRoomMessageToChatMessage(
            ackMessage,
            me.id ?? 'me',
            me.fullName,
          )
          replaceOptimisticMessage(entry.roomId, tempId, confirmedMsg)
        }

        URL.revokeObjectURL(entry.localPreviewUrl)
        pendingFileUploadsRef.current.delete(tempId)
      } catch (err) {
        entry.inFlight = false
        const errorMessage =
          err instanceof Error ? err.message : 'File upload failed.'
        updateOptimisticMessage(entry.roomId, tempId, (msg) => ({
          ...msg,
          uploadState: 'failed',
          uploadProgress: undefined,
          uploadError: errorMessage,
        }))
      } finally {
        syncUploadCountState()
      }
    },
    [
      currentUserRef,
      ensureGroupSocketJoined,
      ensurePersonalRoomJoined,
      pendingRoomEchoesRef,
      replaceOptimisticMessage,
      sendGroupMessage,
      sendRoomMessage,
      syncUploadCountState,
      token,
      updateOptimisticMessage,
    ],
  )

  const handleRetryUpload = useCallback(
    async (tempId: string) => {
      const entry = pendingFileUploadsRef.current.get(tempId)
      if (!entry) {
        setSendError(
          'Original file is no longer available. Please attach and send it again.',
        )
        return
      }
      if (!isConnected) {
        setSendError('Socket is not connected. Reconnect and tap to retry.')
        return
      }
      setSendError(null)
      await executeAttachmentUpload(tempId)
    },
    [executeAttachmentUpload, isConnected],
  )

  const handleDismissFailedUpload = useCallback(
    (roomId: string, tempId: string) => {
      const entry = pendingFileUploadsRef.current.get(tempId)
      if (entry) {
        URL.revokeObjectURL(entry.localPreviewUrl)
        pendingFileUploadsRef.current.delete(tempId)
      }
      setRoomMessages((prev) => ({
        ...prev,
        [roomId]: (prev[roomId] ?? []).filter((msg) => msg.id !== tempId),
      }))
      syncUploadCountState()
    },
    [setRoomMessages, syncUploadCountState],
  )

  const rejoinedPersonalRef = useRef(false)
  useEffect(() => {
    if (!isConnected) {
      rejoinedPersonalRef.current = false
      return
    }

    if (rejoinedPersonalRef.current) return
    rejoinedPersonalRef.current = true

    const roomToRejoin = activePersonalRoomIdRef.current
    if (roomToRejoin && roomToRejoin.startsWith('room:')) {
      const roomUser = personalRoomsRef.current.find(
        (room) => room.id === roomToRejoin,
      )
      if (roomUser?.lastSeen !== 'Left room') {
        joinRoom(roomToRejoin)
      }
    }
  }, [activePersonalRoomIdRef, isConnected, joinRoom, personalRoomsRef])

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
        activePersonalRoomIdRef.current &&
        activePersonalRoomIdRef.current !== roomId
      ) {
        leaveRoom(activePersonalRoomIdRef.current)
      }

      const joined = joinRoom(roomId)
      if (!joined) {
        setRoomError('Unable to join the personal room right now.')
        return false
      }

      setActivePersonalRoomId(roomId)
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

  const handleLeavePersonalRoom = (roomId: string) => {
    leaveRoom(roomId)
    if (activePersonalRoomIdRef.current === roomId) {
      setActivePersonalRoomId(null)
    }
    if (activeRoomIdRef.current === roomId) {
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

  const handleSendMessage = async (
    selectedUser: ChatUser | null,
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
        } else {
          await ensurePersonalRoomJoined(roomId)
        }

        const tempId = `upload-${generateClientMessageId()}`
        const localPreviewUrl = URL.createObjectURL(file)
        const nowIso = new Date().toISOString()
        const me = currentUserRef.current

        const optimisticMsg: ChatMessage = {
          id: tempId,
          senderId: String(me.id ?? 'me'),
          senderName: me.fullName || 'You',
          text: trimmedCaption,
          mediaUrl: localPreviewUrl,
          fileName: file.name,
          fileType: file.type,
          fileSize: file.size,
          uploadState: 'uploading',
          uploadProgress: 0,
          timestamp: formatMessageTime(nowIso),
          createdAt: nowIso,
          isOwn: true,
        }

        pendingFileUploadsRef.current.set(tempId, {
          tempId,
          roomId,
          selectedUser,
          file,
          caption: trimmedCaption,
          localPreviewUrl,
          inFlight: false,
        })

        setRoomMessages((prev) => ({
          ...prev,
          [roomId]: mergeChatMessages(prev[roomId] ?? [], [optimisticMsg]),
        }))

        void executeAttachmentUpload(tempId)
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

      const existingPersonal = personalRoomsRef.current.find(
        (room) => room.id === roomId,
      )
      if (
        activePersonalRoomIdRef.current !== roomId ||
        existingPersonal?.lastSeen === 'Left room'
      ) {
        if (
          activePersonalRoomIdRef.current &&
          activePersonalRoomIdRef.current !== roomId
        ) {
          leaveRoom(activePersonalRoomIdRef.current)
        }
        joinRoom(roomId)
        setActivePersonalRoomId(roomId)
        setActiveRoomId(roomId)
      }

      const clientMessageId = generateClientMessageId()
      pendingRoomEchoesRef.current.push({
        clientMessageId,
        roomId,
        text: messageText,
        createdAt: Date.now(),
      })

      try {
        await sendRoomMessage(roomId, messageText, { clientMessageId })
      } catch (err) {
        pendingRoomEchoesRef.current = pendingRoomEchoesRef.current.filter(
          (entry) => entry.clientMessageId !== clientMessageId,
        )
        throw err
      }

      const me = currentUserRef.current
      const ownMessage = mapRoomMessageToChatMessage(
        {
          userId: me.id ?? 'me',
          fullName: me.fullName,
          roomName: roomId,
          message: messageText,
          createdAt: new Date().toISOString(),
        },
        me.id ?? 'me',
        me.fullName,
      )
      ownMessage.id = `room-msg-${clientMessageId}`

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
      setSendingMessage(false)
    }
  }

  return {
    joiningRoom,
    sendingMessage,
    uploadingFile,
    uploadProgress,
    sendError,
    setSendError,
    handleJoinRoomByEmail,
    handleLeavePersonalRoom,
    handleSendMessage,
    handleRetryUpload,
    handleDismissFailedUpload,
  }
}
