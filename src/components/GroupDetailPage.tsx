import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Profile } from '../hooks/useProfile'
import type { Filter, Group, GroupMember, Priority, Todo, TodoPatch } from '../types'
import { Avatar } from './Avatar'
import { FilterBar } from './FilterBar'
import { PageHero } from './PageHero'
import { PriorityPicker } from './PriorityPicker'
import { ProgressRing } from './ProgressRing'
import { TodoList } from './TodoList'

interface GroupDetailPageProps {
  group: Group | undefined
  profile: Profile
  onAddTask: (
    groupId: string,
    text: string,
    dueDate: string | null,
    priority: Priority,
    assigneeId: string | null,
  ) => void
  onToggleTask: (groupId: string, taskId: string) => void
  onUpdateTask: (groupId: string, taskId: string, patch: TodoPatch) => void
  onDeleteTask: (groupId: string, taskId: string) => void
  onMoveTask: (groupId: string, draggedId: string, targetId: string) => void
  onClearCompleted: (groupId: string) => void
}

export function GroupDetailPage({
  group,
  profile,
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onMoveTask,
  onClearCompleted,
}: GroupDetailPageProps) {
  const [filter, setFilter] = useState<Filter>('all')
  const [text, setText] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const [assigneeId, setAssigneeId] = useState<string>('')
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)

  const counts = useMemo(() => {
    const tasks = group?.tasks ?? []
    return {
      all: tasks.length,
      active: tasks.filter((task) => !task.done).length,
      done: tasks.filter((task) => task.done).length,
    }
  }, [group])

  const visibleTasks = useMemo(() => {
    const tasks = group?.tasks ?? []
    if (filter === 'active') return tasks.filter((task) => !task.done)
    if (filter === 'done') return tasks.filter((task) => task.done)
    return tasks
  }, [group, filter])

  if (!group) {
    return (
      <div className="page page--narrow">
        <div className="panel-card panel-card--empty">
          <span className="mini-empty__emoji" aria-hidden="true">
            🔍
          </span>
          <h1>Group not found</h1>
          <p>It may have been removed, or you may need an invite code to join it.</p>
          <a className="button button--primary" href="#/groups">
            Back to groups
          </a>
        </div>
      </div>
    )
  }

  const done = counts.done
  const total = counts.all
  const isMember = group.members.some((member) => member.email === profile.email)

  function assigneeFor(task: Todo): { name: string; color: GroupMember['color'] } | null {
    const member = group?.members.find((entry) => entry.id === task.assigneeId)
    return member ? { name: member.name, color: member.color } : null
  }

  function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return
    onAddTask(group!.id, trimmed, dueDate || null, priority, assigneeId || null)
    setText('')
    setDueDate('')
    setAssigneeId('')
  }

  async function copyCode() {
    const code = group!.inviteCode
    let ok = false

    if (navigator.clipboard?.writeText) {
      try {
        await Promise.race([
          navigator.clipboard.writeText(code),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('Clipboard timed out')), 700),
          ),
        ])
        ok = true
      } catch {
        ok = false
      }
    }

    if (!ok) {
      // Clipboard API can be blocked (permissions, insecure context).
      // Fall back to the legacy selection method.
      try {
        const area = document.createElement('textarea')
        area.value = code
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        ok = document.execCommand('copy')
        document.body.removeChild(area)
      } catch {
        ok = false
      }
    }

    setCopied(ok)
    setCopyFailed(!ok)
    window.setTimeout(() => {
      setCopied(false)
      setCopyFailed(false)
    }, 2600)
  }

  return (
    <div className="page">
      <PageHero
        eyebrow="Shared group"
        title={`${group.emoji} ${group.name}`}
        subtitle={
          total === 0
            ? 'A fresh shared list. Add the first task below.'
            : `${counts.active} open · ${done} done · ${group.members.length} member${
                group.members.length === 1 ? '' : 's'
              }`
        }
        tone="blue"
        aside={<ProgressRing done={done} total={total} size="lg" />}
      >
        <div className="hero-chips">
          <a className="hero-chip" href="#/groups">
            ← All groups
          </a>
          <span className="hero-chip hero-chip--static">
            {isMember ? 'You are a member' : 'You are viewing this group'}
          </span>
        </div>
      </PageHero>

      <div className="group-layout">
        <div className="group-main">
          <form className="add-form panel group-add" onSubmit={handleAdd} aria-label="Add a group task">
            <div className="add-form__main">
              <label className="sr-only" htmlFor="group-task-text">
                New group task
              </label>
              <input
                id="group-task-text"
                className="add-form__input"
                type="text"
                placeholder="Add something for the group…"
                value={text}
                maxLength={200}
                autoComplete="off"
                onChange={(event) => setText(event.target.value)}
              />
              <button type="submit" className="add-form__submit" disabled={!text.trim()}>
                <span aria-hidden="true">+</span> Add
              </button>
            </div>

            <div className="add-form__options group-add__options">
              <PriorityPicker value={priority} onChange={setPriority} />

              <label className="date-field">
                <span className="date-field__icon" aria-hidden="true">
                  🗓
                </span>
                <span className="sr-only">Due date</span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                />
              </label>

              <label className="assignee-field">
                <span className="assignee-field__label">Assign to</span>
                <select
                  value={assigneeId}
                  onChange={(event) => setAssigneeId(event.target.value)}
                >
                  <option value="">Anyone</option>
                  {group.members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </form>

          <FilterBar
            filter={filter}
            counts={counts}
            onFilter={setFilter}
            onClearCompleted={() => onClearCompleted(group.id)}
          />

          <TodoList
            todos={visibleTasks}
            total={total}
            filter={filter}
            emptyContext="group"
            assigneeFor={assigneeFor}
            onToggle={(taskId) => onToggleTask(group.id, taskId)}
            onDelete={(taskId) => onDeleteTask(group.id, taskId)}
            onUpdate={(taskId, patch) => onUpdateTask(group.id, taskId, patch)}
            onMove={(draggedId, targetId) => onMoveTask(group.id, draggedId, targetId)}
          />

          <p className="app__hint">Assign tasks to friends · drag ⠿ to reorder the shared list</p>
        </div>

        <aside className="group-side" aria-label="Group details">
          <section className="panel-card invite-card">
            <h2>Invite friends</h2>
            <p>Share this code so friends can join and add tasks.</p>
            <div className="invite-code">
              <code>{group.inviteCode}</code>
              <button type="button" className="button button--small button--primary" onClick={copyCode}>
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <p className="invite-card__hint" role="status" aria-live="polite">
              {copied
                ? 'Invite code copied to your clipboard.'
                : copyFailed
                  ? 'Copy is blocked in this browser — select the code and copy it manually.'
                  : 'Friends pick “Join group” and paste it.'}
            </p>
          </section>

          <section className="panel-card">
            <div className="panel-card__head panel-card__head--tight">
              <div>
                <h2>Members</h2>
                <p>{group.members.length} in this group</p>
              </div>
            </div>
            <ul className="member-list">
              {group.members.map((member) => {
                const openTasks = group.tasks.filter(
                  (task) => task.assigneeId === member.id && !task.done,
                ).length
                return (
                  <li key={member.id} className="member-list__item">
                    <Avatar name={member.name} color={member.color} size="sm" />
                    <div className="member-list__body">
                      <strong>
                        {member.name}
                        {member.email === profile.email && <span className="member-you"> · you</span>}
                      </strong>
                      <span>{member.role === 'owner' ? 'Owner' : 'Member'}</span>
                    </div>
                    <span className="member-list__tasks">
                      {openTasks} open
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  )
}
