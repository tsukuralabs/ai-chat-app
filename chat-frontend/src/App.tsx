import { useEffect } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AuthLayout } from './components/AuthLayout'
import { LoginForm } from './auth/LoginForm'
import { SignupForm } from './auth/SignupForm'
import { ChatPage } from './chat/ChatPage'
import './App.css'

function hasAuthToken(): boolean {
  return Boolean(localStorage.getItem('token'))
}

function RequireAuth() {
  return hasAuthToken() ? <Outlet /> : <Navigate to="/login" replace />
}

function RedirectIfAuthenticated() {
  return hasAuthToken() ? <Navigate to="/chat" replace /> : <Outlet />
}

function App() {
  const { pathname } = useLocation()

  useEffect(() => {
    if (pathname === '/chat') {
      document.title = 'ChatMate — Chat'
    } else if (pathname === '/login') {
      document.title = 'ChatMate — Login'
    } else {
      document.title = 'ChatMate — Sign Up'
    }
  }, [pathname])

  return (
    <Routes>
      <Route element={<RedirectIfAuthenticated />}>
        <Route element={<AuthLayout />}>
          <Route path="/" element={<Navigate to="/signup" replace />} />
          <Route path="/signup" element={<SignupForm />} />
          <Route path="/login" element={<LoginForm />} />
        </Route>
      </Route>

      <Route element={<RequireAuth />}>
        <Route path="/chat" element={<ChatPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
