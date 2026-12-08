import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Profile } from '../hooks/useProfile'
import type { JoinResult } from '../hooks/useGroups'
import { navigate } from '../router'
import type { Group } from '../types'
import { Avatar } from './Avatar'
import { PageHero } from './PageHero'

interface GroupsPageProps {
  groups: Group[]
  profile: Profile
  onCreate: (name: string, emoji: string, color: Group['color']) => string
  onJoin: (code: string) => JoinResult
}

const EMOJIS = ['🌿', '☀️', '🚀', '🎯', '🍀', '🏖️', '🎨', '🏔️', '✨']
const COLORS: { value: Group['color']; label: string }[] = [
  { value: 'green', label: 'Green' },
  { value: 'coral', label: 'Coral' },
  { value: 'blue', label: 'Blue' },
]

export function GroupsPage({ groups, profile, onCreate, onJoin }: GroupsPageProps) {
  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState(EMOJIS[0])
  const [color, setColor] = useState<Group['color']>('green')
  const [createError, setCreateError] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [joinError, setJoinError] = useState('')

  const sampleCode = groups.find((group) => group.name === 'Weekend Crew')?.inviteCode ?? 'SUNNY42'

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) {
      setCreateError('Give your group a name first.')
      return
    }
    const id = onCreate(name, emoji, color)
    setName('')
    setEmoji(EMOJIS[0])
    setColor('green')
    setCreateError('')
    setShowCreate(false)
    navigate(`groups/${id}`)
  }

  function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = onJoin(joinCode)
    if (result.ok && result.groupId) {
      navigate(`groups/${result.groupId}`)
      return
    }
    setJoinError(result.message)
  }

  return (
    <div className="page">
      <PageHero
        eyebrow="Better together"
        title="Groups"
        subtitle="Share a list with friends, assign tasks, and get things done together."
        tone="blue"
        aside={
          <div className="hero-progress">
            <span className="hero-big-number">{groups.length}</span>
            <span>{groups.length === 1 ? 'shared group' : 'shared groups'}</span>
          </div>
        }
      />

      <div className="groups-toolbar">
        <button
          type="button"
          className="button button--primary"
          onClick={() => {
            setShowCreate((value) => !value)
            setCreateError('')
          }}
          aria-expanded={showCreate}
          aria-controls="create-group-form"
        >
          {showCreate ? 'Close' : '＋ New group'}
        </button>

        <form className="join-form panel" onSubmit={handleJoin}>
          <label className="sr-only" htmlFor="join-code">
            Invite code
          </label>
          <input
            id="join-code"
            className="join-form__input"
            type="text"
            placeholder="Invite code, e.g. SUNNY42"
            value={joinCode}
            maxLength={10}
            autoComplete="off"
            onChange={(event) => {
              setJoinCode(event.target.value)
              if (joinError) setJoinError('')
            }}
          />
          <button type="submit" className="button button--blue">
            Join group
          </button>
        </form>
      </div>

      {joinError && (
        <p className="inline-note inline-note--error" role="alert">
          {joinError}
        </p>
      )}

      {showCreate && (
        <form id="create-group-form" className="create-group panel" onSubmit={handleCreate}>
          <h2>Create a group</h2>
          <p className="create-group__hint">
            Pick a name and a vibe. We&apos;ll generate a code you can share.
          </p>

          <div className="field">
            <label htmlFor="group-name">Group name</label>
            <input
              id="group-name"
              type="text"
              placeholder="Sunday Hikers"
              value={name}
              maxLength={40}
              onChange={(event) => {
                setName(event.target.value)
                if (createError) setCreateError('')
              }}
              aria-invalid={createError ? true : undefined}
              aria-describedby={createError ? 'group-name-error' : undefined}
            />
            {createError && (
              <p id="group-name-error" className="field__error" role="alert">
                {createError}
              </p>
            )}
          </div>

          <fieldset className="field field--plain">
            <legend>Pick an emoji</legend>
            <div className="emoji-picker">
              {EMOJIS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className="emoji-option"
                  aria-pressed={emoji === option}
                  aria-label={`Use ${option} as the group emoji`}
                  onClick={() => setEmoji(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="field field--plain">
            <legend>Group colour</legend>
            <div className="color-picker">
              {COLORS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`color-option color-option--${option.value}`}
                  aria-pressed={color === option.value}
                  onClick={() => setColor(option.value)}
                >
                  <span className="color-option__dot" aria-hidden="true" />
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          <button type="submit" className="button button--primary">
            Create group
          </button>
        </form>
      )}

      <section aria-labelledby="your-groups-heading">
        <div className="section-head">
          <h2 id="your-groups-heading">Your groups</h2>
          <span className="section-head__count">{groups.length}</span>
        </div>

        {groups.length === 0 ? (
          <div className="panel-card panel-card--empty">
            <span className="mini-empty__emoji" aria-hidden="true">
              👥
            </span>
            <h3>No groups yet</h3>
            <p>Create a group above or join one with a friend&apos;s invite code.</p>
          </div>
        ) : (
          <ul className="groups-grid">
            {groups.map((group) => {
              const active = group.tasks.filter((task) => !task.done).length
              const done = group.tasks.length - active
              const percent =
                group.tasks.length === 0 ? 0 : Math.round((done / group.tasks.length) * 100)
              return (
                <li key={group.id}>
                  <a className={`group-card group-card--${group.color}`} href={`#/groups/${group.id}`}>
                    <div className="group-card__head">
                      <span className="group-card__emoji" aria-hidden="true">
                        {group.emoji}
                      </span>
                      <span className="group-card__role">
                        {group.members.find((member) => member.email === profile.email)?.role ===
                        'owner'
                          ? 'Owner'
                          : 'Member'}
                      </span>
                    </div>
                    <h3>{group.name}</h3>
                    <p className="group-card__meta">
                      {active} open · {done} done
                    </p>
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
                    <div className="group-card__foot">
                      <span className="avatar-stack">
                        {group.members.slice(0, 4).map((member) => (
                          <Avatar
                            key={member.id}
                            name={member.name}
                            color={member.color}
                            size="xs"
                          />
                        ))}
                        {group.members.length > 4 && (
                          <span className="avatar-stack__more">+{group.members.length - 4}</span>
                        )}
                      </span>
                      <span>
                        {group.members.length} member{group.members.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  </a>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {sampleCode && (
        <p className="page-note">
          💡 Tip: join the sample group with code <code>{sampleCode}</code>. Groups are stored in
          this browser for now, so a friend can join by signing in with a second email on this
          device.
        </p>
      )}
    </div>
  )
}
