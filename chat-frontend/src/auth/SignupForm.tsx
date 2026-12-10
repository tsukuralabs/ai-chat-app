import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { FormField } from '../components/FormField'
import { LockIcon, MailIcon, PhoneIcon, UserIcon } from '../components/Icons'
import { useSignup } from '../customHooks/useSignup'

export function SignupForm() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const { signup, loading } = useSignup()

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setSuccessMessage(null)

    const fullName = name.trim()
    const emailId = email.trim()
    const phoneNumber = phone.trim()

    if (!fullName || !emailId || !phoneNumber || !password) {
      setError('Please fill in all fields.')
      return
    }

    try {
      const response = await signup({
        fullName,
        emailId,
        phoneNumber,
        password,
      })
      localStorage.setItem('token', response.token)
      if (response.user) {
        localStorage.setItem('user', JSON.stringify(response.user))
      }
      setSuccessMessage(response.message || 'User registered successfully.')
      setPassword('')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred during signup.',
      )
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <div className="form-header">
        <h2 className="form-title">Create Your Account</h2>
        <p className="form-subtitle">Get started with ChatMate today</p>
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
          id="signup-name"
          name="name"
          label="Full Name"
          placeholder="Full Name"
          autoComplete="name"
          required
          disabled={loading}
          value={name}
          onChange={(e) => setName(e.target.value)}
          icon={<UserIcon width={18} height={18} />}
        />

        <FormField
          id="signup-email"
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
          id="signup-phone"
          name="phone"
          type="tel"
          label="Phone Number"
          placeholder="Phone Number"
          autoComplete="tel"
          required
          disabled={loading}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          icon={<PhoneIcon width={18} height={18} />}
        />

        <FormField
          id="signup-password"
          name="password"
          label="Password"
          placeholder="Password"
          autoComplete="new-password"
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
        {loading ? 'Signing Up...' : 'Sign Up'}
      </button>

      <p className="form-footer-text">
        Already have an account?{' '}
        <Link to="/login" className="inline-link">
          Login
        </Link>
      </p>
    </form>
  )
}
