import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FormField } from '../components/FormField'
import { LockIcon, MailIcon } from '../components/Icons'

export function LoginForm() {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')

  return (
    <form className="auth-form" onSubmit={(e) => e.preventDefault()}>
      <div className="form-header">
        <h2 className="form-title">Welcome Back</h2>
        <p className="form-subtitle">Sign in to continue to ChatMate</p>
      </div>

      <div className="form-fields">
        <FormField
          id="login-identifier"
          name="identifier"
          type="text"
          label="Email or Phone Number"
          placeholder="Email or Phone Number"
          autoComplete="username"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          icon={<MailIcon width={18} height={18} />}
        />

        <FormField
          id="login-password"
          name="password"
          label="Password"
          placeholder="Password"
          autoComplete="current-password"
          isPassword
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          icon={<LockIcon width={18} height={18} />}
        />
      </div>

      <button type="submit" className="submit-button">
        Login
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
