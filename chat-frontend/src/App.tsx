import { useEffect } from 'react'
import type { CSSProperties } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthLayout } from './components/AuthLayout'
import { LoginForm } from './auth/LoginForm'
import { SignupForm } from './auth/SignupForm'
import { colors } from './utils/colors'
import './App.css'

const themeStyles = {
  '--color-background': colors.background,
  '--color-surface': colors.surface,
  '--color-text': colors.text,
  '--color-text-secondary': colors.textSecondary,
  '--color-border': colors.border,
  '--color-primary': colors.primary,
  '--color-primary-hover': colors.primaryHover,
  '--color-primary-bg': colors.primaryBackground,
  '--color-success': colors.success,
  '--color-danger': colors.danger,
  '--color-shadow': colors.shadow,
} as CSSProperties

function App() {
  const { pathname } = useLocation()

  useEffect(() => {
    document.title =
      pathname === '/login' ? 'ChatMate — Login' : 'ChatMate — Sign Up'
  }, [pathname])

  return (
    <div style={themeStyles}>
      <Routes>
        <Route element={<AuthLayout />}>
          <Route path="/" element={<Navigate to="/signup" replace />} />
          <Route path="/signup" element={<SignupForm />} />
          <Route path="/login" element={<LoginForm />} />
          <Route path="*" element={<Navigate to="/signup" replace />} />
        </Route>
      </Routes>
    </div>
  )
}

export default App
