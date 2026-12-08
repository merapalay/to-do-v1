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
import { navigate, parseRoute, useHashRoute } from './router'

export default function App() {
  const { theme, toggleTheme } = useTheme()
  const { session, signIn, signOut } = useAuth()

  if (!session) {
    return (
      <LoginPage
        onSignIn={(email) => {
          signIn(email)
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
      onSignOut={() => {
        signOut()
        navigate('login')
      }}
    />
  )
}

interface SignedInProps {
  session: Session
  theme: Theme
  onToggleTheme: () => void
  onSignOut: () => void
}

const PAGES = ['dashboard', 'tasks', 'groups', 'profile']

function SignedIn({ session, theme, onToggleTheme, onSignOut }: SignedInProps) {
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
          onUpdate={updateProfile}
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
