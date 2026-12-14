import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  useGroupManagement,
  useLatest,
} from '../customHooks/useGroupManagement'
import {
  useIncomingSocketMessages,
  useRoomMessaging,
} from '../customHooks/useRoomMessaging'
import type { PendingRoomEcho } from '../customHooks/useRoomMessaging'
import { useSocketChat } from '../customHooks/useSocketChat'
import type {
  AuthUserSummary,
  ChatMessage,
  ChatUser,
  GroupDetails,
  GroupSummary,
  SocketConnectionStatus,
} from '../types/chat'
import { clearAuthSession, getAuthToken, readCurrentUser } from '../utils/auth'
import {
  createGroupChatUser,
  getPersistedChatStorageKey,
  loadPersistedChatState,
  savePersistedChatState,
} from '../utils/chat'
import { ChatWindow } from './ChatWindow'
import { CreateGroupModal } from './CreateGroupModal'
import { UserSidebar } from './UserSidebar'
import './chat.css'

const MAX_PERSISTED_MESSAGES_PER_ROOM = 50
const PERSIST_DEBOUNCE_MS = 500

function capPersistedRoomMessages(
  roomMessages: Record<string, ChatMessage[]>,
): Record<string, ChatMessage[]> {
  const capped: Record<string, ChatMessage[]> = {}
  for (const [roomId, msgs] of Object.entries(roomMessages)) {
    const persistable = msgs.filter((msg) => !msg.uploadState)
    if (persistable.length > 0) {
      capped[roomId] =
        persistable.length > MAX_PERSISTED_MESSAGES_PER_ROOM
          ? persistable.slice(-MAX_PERSISTED_MESSAGES_PER_ROOM)
          : persistable
    }
  }
  return capped
}

/**
 * Main authenticated chat workspace combining UserSidebar, ChatWindow,
 * and Socket.IO personal & group room messaging.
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
  const [activePersonalRoomId, setActivePersonalRoomId] = useState<string | null>(
    () =>
      initialPersistedState.activeRoomId?.startsWith('room:')
        ? initialPersistedState.activeRoomId
        : null,
  )
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    initialPersistedState.selectedUserId,
  )
  const [roomError, setRoomError] = useState<string | null>(null)
  const [mobileChatOpen, setMobileChatOpen] = useState(
    Boolean(initialPersistedState.selectedUserId),
  )

  const selectedUserIdRef = useLatest(selectedUserId)
  const activeRoomIdRef = useLatest(activeRoomId)
  const activePersonalRoomIdRef = useLatest(activePersonalRoomId)
  const personalRoomsRef = useLatest(personalRooms)
  const groupsRef = useLatest(groups)
  const currentUserRef = useLatest(currentUser)
  const pendingRoomEchoesRef = useRef<PendingRoomEcho[]>([])

  const upsertGroupState = useCallback(
    (
      groupData: GroupSummary | GroupDetails,
      connStatus: SocketConnectionStatus,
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

  const {
    handleIncomingRoomMessage,
    handleIncomingGroupMessage,
    handleReceiveMessage,
  } = useIncomingSocketMessages({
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
  })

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

  const groupManagement = useGroupManagement({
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
  })

  const roomMessaging = useRoomMessaging({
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
    ensureGroupSocketJoined: groupManagement.ensureGroupSocketJoined,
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
  })

  // Debounced, size-capped persistence to localStorage.
  const latestPersistSnapshotRef = useLatest({
    storageKey,
    personalRooms,
    groups,
    roomMessages,
    activeRoomId,
    selectedUserId,
  })
  const persistTimerRef = useRef<number | null>(null)
  const skipPersistFlushRef = useRef(false)

  const flushPersistedState = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current)
      persistTimerRef.current = null
    }
    const snapshot = latestPersistSnapshotRef.current
    savePersistedChatState(snapshot.storageKey, {
      personalRooms: snapshot.personalRooms,
      groups: snapshot.groups,
      roomMessages: capPersistedRoomMessages(snapshot.roomMessages),
      activeRoomId: snapshot.activeRoomId,
      selectedUserId: snapshot.selectedUserId,
    })
  }, [latestPersistSnapshotRef])

  useEffect(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current)
    }
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null
      flushPersistedState()
    }, PERSIST_DEBOUNCE_MS)

    return () => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current)
        persistTimerRef.current = null
      }
    }
  }, [
    storageKey,
    personalRooms,
    groups,
    roomMessages,
    activeRoomId,
    selectedUserId,
    flushPersistedState,
  ])

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (!skipPersistFlushRef.current && persistTimerRef.current !== null) {
        flushPersistedState()
      }
    }
    window.addEventListener('pagehide', handleBeforeUnload)
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('pagehide', handleBeforeUnload)
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [flushPersistedState])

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
        room.roomId === activePersonalRoomId &&
        connectionStatus === 'connected' &&
        room.lastSeen !== 'Left room'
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
  }, [activePersonalRoomId, connectionStatus, groups, personalRooms])

  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedUserId) ?? null,
    [users, selectedUserId],
  )

  const selectedMessages = selectedUser
    ? (roomMessages[selectedUser.id] ?? [])
    : []

  const handleSelectUser = (user: ChatUser) => {
    setRoomError(null)
    roomMessaging.setSendError(null)
    groupManagement.setGroupActionError(null)
    setSelectedUserId(user.id)
    setMobileChatOpen(true)

    const roomId = user.roomId ?? user.id

    if (user.isGroup && user.groupId) {
      // Keep the active personal room joined in the background so switching to a
      // group does not disconnect or flip the personal room status to 'away'.
      setActiveRoomId(roomId)
      setGroups((prev) =>
        prev.map((item) =>
          item.id === user.id ? { ...item, unreadCount: 0 } : item,
        ),
      )

      if (isConnected) {
        void groupManagement.ensureGroupSocketJoined(user.groupId)
      }
      void groupManagement.fetchGroupDetailsAndMessages(user.groupId, 1)
      return
    }

    setActiveRoomId(roomId)
    if (
      activePersonalRoomIdRef.current &&
      activePersonalRoomIdRef.current !== roomId
    ) {
      leaveRoom(activePersonalRoomIdRef.current)
    }

    if (
      isConnected &&
      (activePersonalRoomIdRef.current !== roomId ||
        user.lastSeen === 'Left room')
    ) {
      joinRoom(roomId)
      setActivePersonalRoomId(roomId)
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

  const handleLogout = () => {
    skipPersistFlushRef.current = true
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current)
      persistTimerRef.current = null
    }
    if (activePersonalRoomIdRef.current) {
      leaveRoom(activePersonalRoomIdRef.current)
    }
    if (
      activeRoomIdRef.current &&
      activeRoomIdRef.current !== activePersonalRoomIdRef.current
    ) {
      leaveRoom(activeRoomIdRef.current)
    }
    groupManagement.leaveAllJoinedGroups()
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
          joiningRoom={roomMessaging.joiningRoom}
          onSelectUser={handleSelectUser}
          onJoinRoomByEmail={roomMessaging.handleJoinRoomByEmail}
          onOpenGroupById={groupManagement.handleOpenGroupById}
          onOpenCreateGroup={() => {
            groupManagement.setGroupModalError(null)
            groupManagement.setCreateGroupModalOpen(true)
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
          sendingMessage={roomMessaging.sendingMessage}
          uploadingFile={roomMessaging.uploadingFile}
          uploadProgress={roomMessaging.uploadProgress}
          loadingMessages={groupManagement.groupMessagesLoading}
          hasMoreMessages={
            selectedUser?.groupId
              ? Boolean(groupManagement.groupHasMoreById[selectedUser.groupId])
              : false
          }
          sendError={roomMessaging.sendError}
          socketError={socketError}
          groupDetailsLoading={groupManagement.groupDetailsLoading}
          addingGroupMember={groupManagement.addingGroupMember}
          removingGroupMemberId={groupManagement.removingGroupMemberId}
          leavingGroup={groupManagement.leavingGroup}
          deletingGroup={groupManagement.deletingGroup}
          groupActionError={groupManagement.groupActionError}
          onClearGroupActionError={() =>
            groupManagement.setGroupActionError(null)
          }
          onSendMessage={(text, file) =>
            roomMessaging.handleSendMessage(selectedUser, text, file)
          }
          onRetryUpload={roomMessaging.handleRetryUpload}
          onDismissFailedUpload={roomMessaging.handleDismissFailedUpload}
          onLoadOlderMessages={() =>
            groupManagement.handleLoadOlderGroupMessages(selectedUser)
          }
          onLeaveRoom={roomMessaging.handleLeavePersonalRoom}
          onRefreshGroup={(groupId) =>
            void groupManagement.fetchGroupDetailsAndMessages(groupId, 1)
          }
          onAddGroupMember={groupManagement.handleAddGroupMember}
          onRemoveGroupMember={groupManagement.handleRemoveGroupMember}
          onLeaveGroup={groupManagement.handleLeaveGroup}
          onDeleteGroup={groupManagement.handleDeleteGroup}
          onDismissSendError={() => roomMessaging.setSendError(null)}
          onBack={() => setMobileChatOpen(false)}
        />
      </div>

      <CreateGroupModal
        isOpen={groupManagement.createGroupModalOpen}
        token={token}
        currentUserEmail={currentUser.emailId}
        creating={groupManagement.creatingGroup}
        opening={groupManagement.openingGroup}
        serverError={groupManagement.groupModalError}
        onClearServerError={() => groupManagement.setGroupModalError(null)}
        onClose={() => groupManagement.setCreateGroupModalOpen(false)}
        onCreateGroup={groupManagement.handleCreateGroup}
        onOpenGroupById={groupManagement.handleOpenGroupById}
      />
    </main>
  )
}
