import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FormField } from '../components/FormField'
import { LockIcon, MailIcon, PhoneIcon, UserIcon } from '../components/Icons'

export function SignupForm() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')

  return (
    <form className="auth-form" onSubmit={(e) => e.preventDefault()}>
      <div className="form-header">
        <h2 className="form-title">Create Your Account</h2>
        <p className="form-subtitle">Get started with ChatMate today</p>
      </div>

      <div className="form-fields">
        <FormField
          id="signup-name"
          name="name"
          label="Full Name"
          placeholder="Full Name"
          autoComplete="name"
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
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          icon={<LockIcon width={18} height={18} />}
        />
      </div>

      <button type="submit" className="submit-button">
        Sign Up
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
