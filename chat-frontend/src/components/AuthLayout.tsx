import { NavLink, Outlet } from 'react-router-dom'
import { ChatIllustration, ChatMateLogoIcon } from './Icons'

export function AuthLayout() {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <section className="auth-showcase" aria-label="ChatMate overview">
          <div className="showcase-blob showcase-blob--top" aria-hidden="true" />
          <div
            className="showcase-blob showcase-blob--bottom"
            aria-hidden="true"
          />

          <div className="brand-mark">
            <ChatMateLogoIcon width={32} height={32} className="brand-logo" />
            <span className="brand-name">ChatMate</span>
          </div>

          <div className="showcase-content">
            <h1 className="showcase-title">Connect. Chat. Belong.</h1>
            <p className="showcase-copy">
              A simple and modern chat app
              <br />
              to stay in touch with your people.
            </p>
          </div>

          <div className="showcase-illustration">
            <ChatIllustration className="illustration-svg" />
          </div>
        </section>

        <main className="auth-panel">
          <div className="mobile-brand">
            <ChatMateLogoIcon width={28} height={28} className="brand-logo" />
            <span className="brand-name">ChatMate</span>
          </div>

          <div className="auth-form-container">
            <nav className="auth-tabs" aria-label="Authentication mode">
              <NavLink
                to="/signup"
                className={({ isActive }) =>
                  `auth-tab ${isActive ? 'auth-tab--active' : ''}`.trim()
                }
              >
                Sign Up
              </NavLink>
              <NavLink
                to="/login"
                className={({ isActive }) =>
                  `auth-tab ${isActive ? 'auth-tab--active' : ''}`.trim()
                }
              >
                Login
              </NavLink>
            </nav>

            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
