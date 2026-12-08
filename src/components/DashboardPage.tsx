import { isoDate } from '../lib/data'
import { describeDue } from '../lib/date'
import type { Profile } from '../hooks/useProfile'
import { PRIORITY_LABEL } from '../types'
import type { Group, Priority, Todo } from '../types'
import { Avatar } from './Avatar'
import { PageHero } from './PageHero'
import { ProgressRing } from './ProgressRing'

interface DashboardPageProps {
  profile: Profile
  todos: Todo[]
  groups: Group[]
  onTogglePersonal: (id: string) => void
  onToggleGroupTask: (groupId: string, taskId: string) => void
}

interface UpNextItem {
  key: string
  text: string
  dueDate: string | null
  priority: Priority
  sourceLabel: string
  sourceHref: string
  sourceTone: 'personal' | 'group'
  onToggle: () => void
}

const PRIORITY_WEIGHT: Record<Priority, number> = { high: 0, medium: 1, low: 2 }

export function DashboardPage({
  profile,
  todos,
  groups,
  onTogglePersonal,
  onToggleGroupTask,
}: DashboardPageProps) {
  const today = isoDate(0)
  const firstName = profile.name.trim().split(/\s+/)[0] || 'Friend'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const dateLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })

  const personalActive = todos.filter((todo) => !todo.done).length
  const personalDone = todos.filter((todo) => todo.done).length
  const groupTasks = groups.flatMap((group) => group.tasks)
  const groupActive = groupTasks.filter((task) => !task.done).length
  const groupDone = groupTasks.length - groupActive
  const overdueCount = [...todos, ...groupTasks].filter(
    (todo) => !todo.done && todo.dueDate !== null && todo.dueDate < today,
  ).length
  const peopleCount = groups.reduce((total, group) => total + group.members.length, 0)

  const upNext: UpNextItem[] = [
    ...todos
      .filter((todo) => !todo.done)
      .map((todo) => ({
        key: `personal-${todo.id}`,
        text: todo.text,
        dueDate: todo.dueDate,
        priority: todo.priority,
        sourceLabel: 'My list',
        sourceHref: '#/tasks',
        sourceTone: 'personal' as const,
        onToggle: () => onTogglePersonal(todo.id),
      })),
    ...groups.flatMap((group) =>
      group.tasks
        .filter((task) => !task.done)
        .map((task) => ({
          key: `group-${group.id}-${task.id}`,
          text: task.text,
          dueDate: task.dueDate,
          priority: task.priority,
          sourceLabel: `${group.emoji} ${group.name}`,
          sourceHref: `#/groups/${group.id}`,
          sourceTone: 'group' as const,
          onToggle: () => onToggleGroupTask(group.id, task.id),
        })),
    ),
  ]
    .sort((a, b) => {
      const dueA = a.dueDate ?? '9999-12-31'
      const dueB = b.dueDate ?? '9999-12-31'
      return dueA.localeCompare(dueB) || PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority]
    })
    .slice(0, 5)

  const stats = [
    {
      label: 'Open tasks',
      value: personalActive,
      hint: `${personalDone} completed`,
      tone: 'green',
      icon: '📝',
    },
    {
      label: 'Group tasks',
      value: groupActive,
      hint: `${groupDone} done together`,
      tone: 'blue',
      icon: '👥',
    },
    {
      label: 'Overdue',
      value: overdueCount,
      hint: overdueCount > 0 ? 'A little attention needed' : 'Nothing overdue',
      tone: 'coral',
      icon: '⏰',
    },
    {
      label: 'Groups',
      value: groups.length,
      hint: `${peopleCount} people`,
      tone: 'violet',
      icon: '🌿',
    },
  ]

  return (
    <div className="page">
      <PageHero
        eyebrow={dateLabel}
        title={`${greeting}, ${firstName} 👋`}
        subtitle={
          personalActive + groupActive === 0
            ? 'Your tasks are clear. Enjoy the calm.'
            : `You have ${personalActive + groupActive} open task${
                personalActive + groupActive === 1 ? '' : 's'
              } across your list and groups.`
        }
        aside={
          <div className="hero-progress">
            <ProgressRing
              done={personalDone}
              total={todos.length}
              size="lg"
              label={`${personalDone} of ${todos.length} personal tasks done`}
            />
            <span>
              {personalDone}/{todos.length} personal
            </span>
          </div>
        }
      >
        <div className="hero-chips">
          <a className="hero-chip" href="#/tasks">
            <span aria-hidden="true">＋</span> Add a task
          </a>
          <a className="hero-chip" href="#/groups">
            <span aria-hidden="true">👥</span> Open groups
          </a>
        </div>
      </PageHero>

      <section className="stats" aria-label="Overview">
        {stats.map((stat) => (
          <article key={stat.label} className={`stat stat--${stat.tone}`}>
            <span className="stat__icon" aria-hidden="true">
              {stat.icon}
            </span>
            <span className="stat__value">{stat.value}</span>
            <span className="stat__label">{stat.label}</span>
            <span className="stat__hint">{stat.hint}</span>
          </article>
        ))}
      </section>

      <div className="dash-grid">
        <section className="panel-card" aria-labelledby="up-next-heading">
          <div className="panel-card__head">
            <div>
              <h2 id="up-next-heading">Up next</h2>
              <p>Across your personal list and shared groups.</p>
            </div>
            <a className="text-link" href="#/tasks">
              View tasks →
            </a>
          </div>

          {upNext.length === 0 ? (
            <div className="mini-empty">
              <span aria-hidden="true">🌤️</span>
              <p>Nothing on the horizon. Add a task or plan something with a group.</p>
            </div>
          ) : (
            <ul className="upnext">
              {upNext.map((item) => {
                const due = item.dueDate ? describeDue(item.dueDate) : null
                return (
                  <li key={item.key} className="upnext__item">
                    <label className="todo-check upnext__check">
                      <input
                        type="checkbox"
                        className="todo-check__input"
                        checked={false}
                        onChange={item.onToggle}
                      />
                      <span className="todo-check__box" aria-hidden="true">
                        <svg viewBox="0 0 16 16">
                          <path
                            d="M3.5 8.5l3 3 6-7"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                      <span className="sr-only">Mark “{item.text}” complete</span>
                    </label>

                    <div className="upnext__body">
                      <span className="upnext__text">{item.text}</span>
                      <div className="upnext__meta">
                        <a
                          className={`source-pill source-pill--${item.sourceTone}`}
                          href={item.sourceHref}
                        >
                          {item.sourceLabel}
                        </a>
                        {due && (
                          <span
                            className={`due-badge due-badge--${due.state}`}
                            title={due.full}
                          >
                            <span aria-hidden="true">🗓</span> {due.label}
                          </span>
                        )}
                        <span className={`priority-pill priority-pill--${item.priority}`}>
                          {PRIORITY_LABEL[item.priority]}
                        </span>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="panel-card" aria-labelledby="groups-heading">
          <div className="panel-card__head">
            <div>
              <h2 id="groups-heading">Your groups</h2>
              <p>Shared lists, shared wins.</p>
            </div>
            <a className="text-link" href="#/groups">
              All groups →
            </a>
          </div>

          {groups.length === 0 ? (
            <div className="mini-empty">
              <span aria-hidden="true">👥</span>
              <p>No groups yet. Create one and invite a friend with a code.</p>
              <a className="button button--small button--primary" href="#/groups">
                Create a group
              </a>
            </div>
          ) : (
            <ul className="group-mini">
              {groups.slice(0, 3).map((group) => {
                const active = group.tasks.filter((task) => !task.done).length
                const done = group.tasks.length - active
                const percent = group.tasks.length === 0 ? 0 : Math.round((done / group.tasks.length) * 100)
                return (
                  <li key={group.id}>
                    <a className="group-mini__link" href={`#/groups/${group.id}`}>
                      <span
                        className={`group-mini__emoji group-mini__emoji--${group.color}`}
                        aria-hidden="true"
                      >
                        {group.emoji}
                      </span>
                      <div className="group-mini__body">
                        <div className="group-mini__top">
                          <strong>{group.name}</strong>
                          <span>{active} open</span>
                        </div>
                        <div
                          className="progress-bar"
                          role="progressbar"
                          aria-valuenow={percent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`${group.name} progress`}
                        >
                          <span style={{ width: `${percent}%` }} />
                        </div>
                        <div className="group-mini__foot">
                          <span className="avatar-stack">
                            {group.members.slice(0, 3).map((member) => (
                              <Avatar
                                key={member.id}
                                name={member.name}
                                color={member.color}
                                size="xs"
                              />
                            ))}
                            {group.members.length > 3 && (
                              <span className="avatar-stack__more">
                                +{group.members.length - 3}
                              </span>
                            )}
                          </span>
                          <span>{group.members.length} members</span>
                        </div>
                      </div>
                    </a>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
