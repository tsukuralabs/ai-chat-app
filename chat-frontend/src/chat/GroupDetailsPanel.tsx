import { useState } from 'react'
import type { FormEvent } from 'react'
import { CMButton } from '../components/commonComponents/CMButton'
import { CMText } from '../components/commonComponents/CMText'
import { PlusIcon, TrashIcon, XIcon } from '../components/Icons'
import type { ChatUser, SocketConnectionStatus } from '../types/chat'
import { getUserInitials, isValidEmail } from '../utils/chat'

export interface GroupDetailsPanelProps {
  group: ChatUser
  currentUserId?: number | string
  connectionStatus: SocketConnectionStatus
  loadingDetails?: boolean
  addingMember?: boolean
  removingMemberId?: number | null
  leavingGroup?: boolean
  deletingGroup?: boolean
  actionError?: string | null
  onClearActionError?: () => void
  onRefreshGroup?: (groupId: number) => void
  onAddMember?: (groupId: number, emailId: string) => Promise<boolean>
  onRemoveMember?: (groupId: number, userId: number) => Promise<boolean>
  onLeaveGroup?: (groupId: number) => Promise<boolean>
  onDeleteGroup?: (groupId: number) => Promise<boolean>
}

/**
 * Expandable panel inside ChatWindow for viewing and managing group details,
 * members (add/remove for admins), leaving, and deleting the group.
 */
export function GroupDetailsPanel({
  group,
  currentUserId,
  connectionStatus,
  loadingDetails = false,
  addingMember = false,
  removingMemberId = null,
  leavingGroup = false,
  deletingGroup = false,
  actionError = null,
  onClearActionError,
  onRefreshGroup,
  onAddMember,
  onRemoveMember,
  onLeaveGroup,
  onDeleteGroup,
}: GroupDetailsPanelProps) {
  const [memberEmail, setMemberEmail] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const groupId = group.groupId
  if (!groupId) return null

  const isAdmin = group.groupRole === 'admin'
  const members = group.members ?? []
  const displayError = localError || actionError

  const handleAddSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLocalError(null)
    onClearActionError?.()

    const trimmed = memberEmail.trim().toLowerCase()
    if (!isValidEmail(trimmed)) {
      setLocalError('Enter a valid email address.')
      return
    }

    if (!onAddMember) return
    const ok = await onAddMember(groupId, trimmed)
    if (ok) {
      setMemberEmail('')
    }
  }

  return (
    <div className="group-details-panel">
      <div className="group-details-panel__meta">
        <div className="group-details-panel__meta-items">
          <CMText variant="caption" color="primary" weight="semibold">
            Group #{groupId}
          </CMText>
          <CMText variant="caption" color="secondary">
            Room: {group.roomId ?? `group:${groupId}`}
          </CMText>
          <CMText variant="caption" color="secondary">
            Role: {isAdmin ? 'Admin' : 'Member'}
          </CMText>
          <CMText variant="caption" color="secondary">
            Socket: {connectionStatus}
          </CMText>
        </div>

        <div className="group-details-panel__actions">
          {onRefreshGroup ? (
            <CMButton
              type="button"
              variant="ghost"
              size="sm"
              loading={loadingDetails}
              loadingText="Refreshing..."
              onClick={() => onRefreshGroup(groupId)}
            >
              Refresh
            </CMButton>
          ) : null}

          {onLeaveGroup ? (
            <CMButton
              type="button"
              variant="secondary"
              size="sm"
              loading={leavingGroup}
              loadingText="Leaving..."
              onClick={() => void onLeaveGroup(groupId)}
            >
              Leave Group
            </CMButton>
          ) : null}

          {isAdmin && onDeleteGroup ? (
            confirmDelete ? (
              <div className="group-details-panel__confirm-delete">
                <CMButton
                  type="button"
                  variant="danger"
                  size="sm"
                  loading={deletingGroup}
                  loadingText="Deleting..."
                  onClick={() => void onDeleteGroup(groupId)}
                >
                  Confirm Delete
                </CMButton>
                <CMButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={deletingGroup}
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </CMButton>
              </div>
            ) : (
              <CMButton
                type="button"
                variant="danger"
                size="sm"
                leftIcon={<TrashIcon width={14} height={14} />}
                onClick={() => setConfirmDelete(true)}
              >
                Delete Group
              </CMButton>
            )
          ) : null}
        </div>
      </div>

      {displayError ? (
        <CMText variant="caption" color="danger" role="alert">
          {displayError}
        </CMText>
      ) : null}

      {isAdmin && onAddMember ? (
        <form
          className="group-details-panel__add-form"
          onSubmit={handleAddSubmit}
        >
          <input
            type="email"
            value={memberEmail}
            onChange={(e) => {
              setMemberEmail(e.target.value)
              if (localError) setLocalError(null)
              if (actionError) onClearActionError?.()
            }}
            placeholder="Add member by email..."
            aria-label="Add group member by email"
            className="group-details-panel__input"
            disabled={addingMember}
          />
          <CMButton
            type="submit"
            variant="primary"
            size="sm"
            loading={addingMember}
            loadingText="Adding..."
            disabled={!memberEmail.trim()}
            leftIcon={<PlusIcon width={14} height={14} />}
          >
            Add Member
          </CMButton>
        </form>
      ) : null}

      <div className="group-details-panel__members">
        <CMText variant="caption" weight="semibold" color="secondary">
          MEMBERS ({members.length})
        </CMText>
        {members.length === 0 ? (
          <CMText variant="caption" color="secondary">
            {loadingDetails
              ? 'Loading group members...'
              : 'Member list not loaded yet.'}
          </CMText>
        ) : (
          <div className="group-details-panel__member-list">
            {members.map((member) => {
              const isSelf =
                currentUserId !== undefined &&
                String(member.id) === String(currentUserId)
              const isRemoving = removingMemberId === member.id

              return (
                <div key={member.id} className="group-details-panel__member">
                  <div className="group-details-panel__member-info">
                    <span
                      className="group-details-panel__member-avatar"
                      aria-hidden="true"
                    >
                      {getUserInitials(member.fullName)}
                    </span>
                    <div className="group-details-panel__member-text">
                      <CMText variant="caption" weight="semibold" truncate>
                        {member.fullName}
                        {isSelf ? ' (You)' : ''}
                      </CMText>
                      <CMText variant="caption" color="secondary" truncate>
                        {member.emailId}
                      </CMText>
                    </div>
                  </div>

                  <div className="group-details-panel__member-actions">
                    <span
                      className={`group-details-panel__role-badge ${
                        member.role === 'admin'
                          ? 'group-details-panel__role-badge--admin'
                          : ''
                      }`.trim()}
                    >
                      {member.role}
                    </span>

                    {isAdmin && !isSelf && onRemoveMember ? (
                      <CMButton
                        type="button"
                        variant="ghost"
                        size="sm"
                        loading={isRemoving}
                        disabled={isRemoving}
                        aria-label={`Remove ${member.fullName}`}
                        title={`Remove ${member.fullName}`}
                        onClick={() => void onRemoveMember(groupId, member.id)}
                        leftIcon={<XIcon width={14} height={14} />}
                      />
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
