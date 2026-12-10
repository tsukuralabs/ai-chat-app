import { useState } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import { EyeIcon, EyeOffIcon } from './Icons'

interface FormFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  id: string
  label: string
  icon?: ReactNode
  isPassword?: boolean
}

export function FormField({
  id,
  label,
  icon,
  isPassword = false,
  type = 'text',
  className = '',
  ...inputProps
}: FormFieldProps) {
  const [showPassword, setShowPassword] = useState(false)
  const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : type

  return (
    <div className={`input-wrapper ${className}`.trim()}>
      {icon ? <span className="input-icon">{icon}</span> : null}
      <input
        id={id}
        type={resolvedType}
        aria-label={label}
        className="field-input"
        {...inputProps}
      />
      {isPassword ? (
        <button
          type="button"
          className="password-toggle"
          onClick={() => setShowPassword((prev) => !prev)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          aria-pressed={showPassword}
        >
          {showPassword ? (
            <EyeOffIcon width={18} height={18} />
          ) : (
            <EyeIcon width={18} height={18} />
          )}
        </button>
      ) : null}
    </div>
  )
}
