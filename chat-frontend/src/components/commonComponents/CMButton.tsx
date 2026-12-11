import type { ButtonHTMLAttributes, ReactNode } from 'react'
import './CMButton.css'

export type CMButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'

export type CMButtonSize = 'sm' | 'md' | 'lg'

export interface CMButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: CMButtonVariant
  size?: CMButtonSize
  fullWidth?: boolean
  loading?: boolean
  loadingText?: string
  leftIcon?: ReactNode
  rightIcon?: ReactNode
}

/**
 * Shared button component aligned with the ChatMate theme tokens.
 */
export function CMButton({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  loadingText,
  leftIcon,
  rightIcon,
  type = 'button',
  disabled = false,
  className = '',
  children,
  ...restProps
}: CMButtonProps) {
  const isDisabled = disabled || loading
  const displayContent = loading && loadingText ? loadingText : children
  const hasContent =
    displayContent !== undefined &&
    displayContent !== null &&
    displayContent !== false &&
    displayContent !== ''

  const classes = [
    'cm-button',
    `cm-button--${variant}`,
    `cm-button--${size}`,
    fullWidth ? 'cm-button--full-width' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type={type}
      className={classes}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      {...restProps}
    >
      {loading ? (
        <span className="cm-button__spinner" aria-hidden="true" />
      ) : leftIcon ? (
        <span className="cm-button__icon">{leftIcon}</span>
      ) : null}

      {hasContent ? <span>{displayContent}</span> : null}

      {!loading && rightIcon ? (
        <span className="cm-button__icon">{rightIcon}</span>
      ) : null}
    </button>
  )
}
