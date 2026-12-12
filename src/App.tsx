import { useEffect } from 'react'
import { AppShell } from './components/AppShell'
import { DashboardPage } from './components/DashboardPage'
import { GroupsPage } from './components/GroupsPage'
import { GroupDetailPage } from './components/GroupDetailPage'
import { LoginPage } from './components/LoginPage'
import { ProfilePage } from './components/ProfilePage'
import { TasksPage } from './components/TasksPage'
import type { Session } from './hooks/useAuth'
import { useAuth } from './hooks/useAuth'
import { useGroups } from './hooks/useGroups'
import { useProfile } from './hooks/useProfile'
import { useTheme } from './hooks/useTheme'
import type { Theme } from './hooks/useTheme'
import { useTodos } from './hooks/useTodos'
import { clearLocalAccountData } from './lib/data'
import { navigate, parseRoute, useHashRoute } from './router'

export default function App() {
  const { theme, toggleTheme } = useTheme()
  const {
    session,
    booting,
    bootError,
    requestCode,
    verifyCode,
    signInWithPassword,
    setPassword,
    signOut,
    deleteAccount,
  } = useAuth()

  if (booting) {
    return (
      <div className="auth">
        <div className="auth__card auth__card--booting" role="status" aria-live="polite">
          <div className="auth__brand">
            <span className="auth__logo" aria-hidden="true">
              ✓
            </span>
            <span className="auth__brand-name">
              TO_DO<span className="auth__version">_v1</span>
            </span>
          </div>
          <div className="auth__sent-icon" aria-hidden="true">
            🔐
          </div>
          <h1 className="auth__title">Signing you in…</h1>
          <p className="auth__subtitle">One moment while we check your link.</p>
        </div>
      </div>
    )
  }

  if (!session) {
    return (
      <LoginPage
        bootError={bootError}
        onRequestCode={requestCode}
        onVerifyCode={async (email, code) => {
          await verifyCode(email, code)
          navigate('dashboard')
        }}
        onPasswordSignIn={async (email, password) => {
          await signInWithPassword(email, password)
          navigate('dashboard')
        }}
      />
    )
  }

  return (
    <SignedIn
      key={session.email}
      session={session}
      theme={theme}
      onToggleTheme={toggleTheme}
      onSetPassword={setPassword}
      onDeleteAccount={async (password) => {
        await deleteAccount(password)
        clearLocalAccountData(session.email)
        navigate('login')
      }}
      onSignOut={async () => {
        await signOut()
        navigate('login')
      }}
    />
  )
}

interface SignedInProps {
  session: Session
  theme: Theme
  onToggleTheme: () => void
  onSetPassword: (password: string, currentPassword?: string) => Promise<void>
  onDeleteAccount: (password?: string) => Promise<void>
  onSignOut: () => Promise<void>
}

const PAGES = ['dashboard', 'tasks', 'groups', 'profile']

function SignedIn({
  session,
  theme,
  onToggleTheme,
  onSetPassword,
  onDeleteAccount,
  onSignOut,
}: SignedInProps) {
  const route = useHashRoute()
  const { page, id } = parseRoute(route)

  const { profile, updateProfile } = useProfile(session.email)
  const me = { name: profile.name, email: profile.email, color: profile.color }

  const { todos, addTodo, toggleTodo, deleteTodo, updateTodo, moveTodo, clearCompleted } =
    useTodos(session.email)
  const {
    groups,
    createGroup,
    joinGroup,
    addGroupTask,
    updateGroupTask,
    toggleGroupTask,
    deleteGroupTask,
    clearCompletedGroupTasks,
    moveGroupTask,
  } = useGroups(me)

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [route])

  const activePage = PAGES.includes(page) ? page : 'dashboard'
  const myGroups = groups.filter((group) =>
    group.members.some((member) => member.email === session.email),
  )
  const activeGroup = activePage === 'groups' && id ? myGroups.find((group) => group.id === id) : undefined

  function renderPage() {
    if (activePage === 'tasks') {
      return (
        <TasksPage
          todos={todos}
          onAdd={addTodo}
          onToggle={toggleTodo}
          onDelete={deleteTodo}
          onUpdate={updateTodo}
          onMove={moveTodo}
          onClearCompleted={clearCompleted}
        />
      )
    }

    if (activePage === 'groups') {
      if (id) {
        return (
          <GroupDetailPage
            group={activeGroup}
            profile={profile}
            onAddTask={addGroupTask}
            onToggleTask={toggleGroupTask}
            onUpdateTask={updateGroupTask}
            onDeleteTask={deleteGroupTask}
            onMoveTask={moveGroupTask}
            onClearCompleted={clearCompletedGroupTasks}
          />
        )
      }
      return (
        <GroupsPage
          groups={myGroups}
          profile={profile}
          onCreate={createGroup}
          onJoin={joinGroup}
        />
      )
    }

    if (activePage === 'profile') {
      return (
        <ProfilePage
          profile={profile}
          todos={todos}
          groups={myGroups}
          theme={theme}
          hasPassword={session.hasPassword}
          onUpdate={updateProfile}
          onSetPassword={onSetPassword}
          onDeleteAccount={onDeleteAccount}
          onToggleTheme={onToggleTheme}
          onSignOut={onSignOut}
        />
      )
    }

    return (
      <DashboardPage
        profile={profile}
        todos={todos}
        groups={myGroups}
        onTogglePersonal={toggleTodo}
        onToggleGroupTask={toggleGroupTask}
      />
    )
  }

  return (
    <AppShell
      profile={profile}
      theme={theme}
      activePage={activePage}
      onToggleTheme={onToggleTheme}
    >
      {renderPage()}
    </AppShell>
  )
}
