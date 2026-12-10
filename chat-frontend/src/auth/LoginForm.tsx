import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { FormField } from '../components/FormField'
import { LockIcon, MailIcon } from '../components/Icons'
import { useLogin } from '../customHooks/useLogin'

export function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const { login, loading } = useLogin()

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setSuccessMessage(null)

    const emailId = email.trim()

    if (!emailId || !password) {
      setError('Email and password are required.')
      return
    }

    try {
      const response = await login({ emailId, password })
      localStorage.setItem('token', response.token)
      setSuccessMessage(response.message || 'Login successful')
      setPassword('')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred during login.',
      )
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <div className="form-header">
        <h2 className="form-title">Welcome Back</h2>
        <p className="form-subtitle">Sign in to continue to ChatMate</p>
      </div>

      {error ? (
        <p className="form-feedback form-feedback--error" role="alert">
          {error}
        </p>
      ) : null}

      {successMessage ? (
        <p className="form-feedback form-feedback--success" role="status">
          {successMessage}
        </p>
      ) : null}

      <div className="form-fields">
        <FormField
          id="login-email"
          name="email"
          type="email"
          label="Email Address"
          placeholder="Email Address"
          autoComplete="email"
          required
          disabled={loading}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          icon={<MailIcon width={18} height={18} />}
        />

        <FormField
          id="login-password"
          name="password"
          label="Password"
          placeholder="Password"
          autoComplete="current-password"
          isPassword
          required
          disabled={loading}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          icon={<LockIcon width={18} height={18} />}
        />
      </div>

      <button
        type="submit"
        className="submit-button"
        disabled={loading}
      >
        {loading ? 'Logging in...' : 'Login'}
      </button>

      <p className="form-footer-text">
        Don&apos;t have an account?{' '}
        <Link to="/signup" className="inline-link">
          Sign Up
        </Link>
      </p>
    </form>
  )
}
