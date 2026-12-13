import { useState } from 'react'
import type { FormEvent } from 'react'
import { verifyUserByEmailApi } from '../api/chatApi'
import { CMButton } from '../components/commonComponents/CMButton'
import { CMText } from '../components/commonComponents/CMText'
import { PlusIcon, UsersIcon, XIcon } from '../components/Icons'
import type { VerifiedUserSummary } from '../types/chat'
import { isValidEmail } from '../utils/chat'

export interface CreateGroupModalProps {
  isOpen: boolean
  token: string | null
  currentUserEmail?: string
  creating?: boolean
  opening?: boolean
  serverError?: string | null
  onClearServerError?: () => void
  onClose: () => void
  onCreateGroup: (name: string, memberIds: number[]) => Promise<boolean>
  onOpenGroupById: (groupId: number) => Promise<boolean>
}

type ModalTab = 'create' | 'open'

/**
 * Modal allowing users to create a new group (with optional initial members by email)
 * or open an existing group they belong to by Group ID.
 */
export function CreateGroupModal({
  isOpen,
  token,
  currentUserEmail,
  creating = false,
  opening = false,
  serverError = null,
  onClearServerError,
  onClose,
  onCreateGroup,
  onOpenGroupById,
}: CreateGroupModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('create')
  const [groupName, setGroupName] = useState('')
  const [memberEmailInput, setMemberEmailInput] = useState('')
  const [selectedMembers, setSelectedMembers] = useState<VerifiedUserSummary[]>(
    [],
  )
  const [verifyingMember, setVerifyingMember] = useState(false)
  const [groupIdInput, setGroupIdInput] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  if (!isOpen) return null

  const resetAndClose = () => {
    setFormError(null)
    onClearServerError?.()
    setGroupName('')
    setMemberEmailInput('')
    setSelectedMembers([])
    setGroupIdInput('')
    onClose()
  }

  const handleAddInitialMember = async () => {
    const email = memberEmailInput.trim().toLowerCase()
    setFormError(null)

    if (!isValidEmail(email)) {
      setFormError('Enter a valid email address to add a member.')
      return
    }

    if (
      currentUserEmail &&
      currentUserEmail.trim().toLowerCase() === email
    ) {
      setFormError('You are automatically added as the group admin.')
      return
    }

    if (selectedMembers.some((m) => m.emailId.toLowerCase() === email)) {
      setFormError('That user is already in the member list.')
      return
    }

    setVerifyingMember(true)
    try {
      const res = await verifyUserByEmailApi(email, token)
      if (!res.exists || !res.user) {
        setFormError(res.message || 'No user found with that email address.')
        return
      }

      const verifiedUser = res.user
      setSelectedMembers((prev) =>
        prev.some((m) => m.id === verifiedUser.id)
          ? prev
          : [...prev, verifiedUser],
      )
      setMemberEmailInput('')
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to verify user email.',
      )
    } finally {
      setVerifyingMember(false)
    }
  }

  const handleRemoveSelectedMember = (userId: number) => {
    setSelectedMembers((prev) => prev.filter((member) => member.id !== userId))
  }

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    const trimmedName = groupName.trim()
    if (!trimmedName) {
      setFormError('Group name is required.')
      return
    }

    if (trimmedName.length > 100) {
      setFormError('Group name cannot exceed 100 characters.')
      return
    }

    const success = await onCreateGroup(
      trimmedName,
      selectedMembers.map((member) => member.id),
    )

    if (success) {
      resetAndClose()
    }
  }

  const handleOpenSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    const raw = groupIdInput.trim().toLowerCase()
    const normalized = raw.startsWith('group:')
      ? raw.slice('group:'.length)
      : raw.startsWith('#')
        ? raw.slice(1)
        : raw

    const parsedId = Number(normalized)
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      setFormError('Enter a valid positive Group ID (e.g., 1 or group:1).')
      return
    }

    const success = await onOpenGroupById(parsedId)
    if (success) {
      resetAndClose()
    }
  }

  const isBusy = creating || opening || verifyingMember
  const displayError = formError || serverError

  return (
    <div
      className="group-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-modal-title"
      onClick={resetAndClose}
    >
      <div
        className="group-modal-card"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="group-modal__header">
          <div className="group-modal__title-row">
            <span className="group-modal__icon-badge" aria-hidden="true">
              <UsersIcon width={18} height={18} />
            </span>
            <CMText as="h2" id="group-modal-title" variant="h3" weight="bold">
              Group Chat
            </CMText>
          </div>
          <CMButton
            variant="ghost"
            size="sm"
            onClick={resetAndClose}
            aria-label="Close group dialog"
            leftIcon={<XIcon width={16} height={16} />}
          />
        </div>

        <div className="group-modal__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'create'}
            className={`group-modal__tab ${
              activeTab === 'create' ? 'group-modal__tab--active' : ''
            }`.trim()}
            onClick={() => {
              setActiveTab('create')
              setFormError(null)
              onClearServerError?.()
            }}
          >
            Create Group
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'open'}
            className={`group-modal__tab ${
              activeTab === 'open' ? 'group-modal__tab--active' : ''
            }`.trim()}
            onClick={() => {
              setActiveTab('open')
              setFormError(null)
              onClearServerError?.()
            }}
          >
            Open by Group ID
          </button>
        </div>

        {displayError ? (
          <CMText
            variant="caption"
            color="danger"
            role="alert"
            className="group-modal__error"
          >
            {displayError}
          </CMText>
        ) : null}

        {activeTab === 'create' ? (
          <form className="group-modal__form" onSubmit={handleCreateSubmit}>
            <label className="group-modal__field">
              <CMText variant="label" weight="semibold">
                Group Name
              </CMText>
              <input
                type="text"
                maxLength={100}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="e.g., Engineering Team"
                className="group-modal__input"
                disabled={isBusy}
                autoFocus
              />
            </label>

            <div className="group-modal__field">
              <CMText variant="label" weight="semibold">
                Add Members (optional)
              </CMText>
              <div className="group-modal__inline-row">
                <input
                  type="email"
                  value={memberEmailInput}
                  onChange={(e) => setMemberEmailInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void handleAddInitialMember()
                    }
                  }}
                  placeholder="Enter member email..."
                  className="group-modal__input"
                  disabled={isBusy}
                />
                <CMButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={verifyingMember}
                  disabled={!memberEmailInput.trim() || creating}
                  onClick={() => void handleAddInitialMember()}
                  leftIcon={<PlusIcon width={14} height={14} />}
                >
                  Add
                </CMButton>
              </div>
            </div>

            {selectedMembers.length > 0 ? (
              <div className="group-modal__chips">
                {selectedMembers.map((member) => (
                  <span key={member.id} className="group-modal__chip">
                    <span>{member.fullName || member.emailId}</span>
                    <button
                      type="button"
                      className="group-modal__chip-remove"
                      onClick={() => handleRemoveSelectedMember(member.id)}
                      aria-label={`Remove ${member.fullName}`}
                    >
                      <XIcon width={12} height={12} />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="group-modal__actions">
              <CMButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetAndClose}
                disabled={creating}
              >
                Cancel
              </CMButton>
              <CMButton
                type="submit"
                variant="primary"
                size="sm"
                loading={creating}
                loadingText="Creating..."
                disabled={!groupName.trim()}
              >
                Create Group
              </CMButton>
            </div>
          </form>
        ) : (
          <form className="group-modal__form" onSubmit={handleOpenSubmit}>
            <label className="group-modal__field">
              <CMText variant="label" weight="semibold">
                Group ID
              </CMText>
              <input
                type="text"
                value={groupIdInput}
                onChange={(e) => setGroupIdInput(e.target.value)}
                placeholder="e.g., 1 or group:1"
                className="group-modal__input"
                disabled={opening}
                autoFocus
              />
            </label>
            <CMText variant="caption" color="secondary">
              Enter the numeric ID of a group you are already a member of to
              load its details and messages.
            </CMText>

            <div className="group-modal__actions">
              <CMButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetAndClose}
                disabled={opening}
              >
                Cancel
              </CMButton>
              <CMButton
                type="submit"
                variant="primary"
                size="sm"
                loading={opening}
                loadingText="Opening..."
                disabled={!groupIdInput.trim()}
              >
                Open Group
              </CMButton>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
