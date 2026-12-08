import type { ReactNode } from 'react'
import type { Profile } from '../hooks/useProfile'
import type { Theme } from '../hooks/useTheme'
import { Avatar } from './Avatar'

interface AppShellProps {
  profile: Profile
  theme: Theme
  activePage: string
  onToggleTheme: () => void
  children: ReactNode
}

const NAV = [
  { page: 'dashboard', href: '#/dashboard', label: 'Dashboard', icon: '🏡' },
  { page: 'tasks', href: '#/tasks', label: 'My tasks', icon: '✅' },
  { page: 'groups', href: '#/groups', label: 'Groups', icon: '👥' },
  { page: 'profile', href: '#/profile', label: 'Profile', icon: '🙂' },
]

export function AppShell({ profile, theme, activePage, onToggleTheme, children }: AppShellProps) {
  const nextTheme = theme === 'dark' ? 'light' : 'dark'

  return (
    <div className="app">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('main-content')?.focus()
        }}
      >
        Skip to content
      </a>

      <div className="app__shell app__shell--wide">
        <header className="topbar">
          <a className="topbar__brand" href="#/dashboard">
            <span className="topbar__logo" aria-hidden="true">
              ✓
            </span>
            <span className="topbar__name">
              TO_DO<span className="topbar__version">_v1</span>
            </span>
          </a>

          <nav className="topnav" aria-label="Main">
            {NAV.map((item) => (
              <a
                key={item.page}
                className={`topnav__link${activePage === item.page ? ' topnav__link--active' : ''}`}
                href={item.href}
                aria-current={activePage === item.page ? 'page' : undefined}
              >
                <span className="topnav__icon" aria-hidden="true">
                  {item.icon}
                </span>
                {item.label}
              </a>
            ))}
          </nav>

          <div className="topbar__actions">
            <button
              type="button"
              className="icon-button icon-button--chrome"
              onClick={onToggleTheme}
              aria-label={`Switch to ${nextTheme} theme`}
              title={`Switch to ${nextTheme} theme`}
            >
              <span aria-hidden="true">{theme === 'dark' ? '☀️' : '🌙'}</span>
            </button>
            <a
              className="topbar__profile"
              href="#/profile"
              aria-label={`Profile for ${profile.name}`}
              title={profile.name}
            >
              <Avatar name={profile.name} color={profile.color} size="sm" />
            </a>
          </div>
        </header>

        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  )
}
