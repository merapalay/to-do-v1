import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Profile } from '../hooks/useProfile'
import type { Theme } from '../hooks/useTheme'
import { AVATAR_COLORS } from '../lib/data'
import type { AvatarColor, Group, Todo } from '../types'
import { Avatar } from './Avatar'
import { PageHero } from './PageHero'

interface ProfilePageProps {
  profile: Profile
  todos: Todo[]
  groups: Group[]
  theme: Theme
  onUpdate: (patch: Partial<Pick<Profile, 'name' | 'bio' | 'color'>>) => void
  onToggleTheme: () => void
  onSignOut: () => void
}

const COLOR_LABEL: Record<AvatarColor, string> = {
  green: 'Green',
  coral: 'Coral',
  blue: 'Blue',
  amber: 'Amber',
  violet: 'Violet',
}

export function ProfilePage({
  profile,
  todos,
  groups,
  theme,
  onUpdate,
  onToggleTheme,
  onSignOut,
}: ProfilePageProps) {
  const [name, setName] = useState(profile.name)
  const [bio, setBio] = useState(profile.bio)
  const [color, setColor] = useState<AvatarColor>(profile.color)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  const done = todos.filter((todo) => todo.done).length
  const sharedOpen = groups.reduce(
    (total, group) => total + group.tasks.filter((task) => !task.done).length,
    0,
  )
  const memberSince = new Date(profile.createdAt).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) {
      setError('Your display name cannot be empty.')
      return
    }
    onUpdate({ name: name.trim(), bio: bio.trim(), color })
    setError('')
    setFeedback('Profile saved.')
    window.setTimeout(() => setFeedback(''), 2500)
  }

  return (
    <div className="page page--narrow">
      <PageHero
        eyebrow="Your account"
        title={profile.name}
        subtitle={profile.email}
        tone="coral"
        aside={<Avatar name={profile.name} color={profile.color} size="xl" />}
      />

      <div className="profile-grid">
        <form className="panel-card profile-form" onSubmit={handleSave}>
          <div className="panel-card__head panel-card__head--tight">
            <div>
              <h2>Profile details</h2>
              <p>How friends see you in shared groups.</p>
            </div>
          </div>

          <div className="field">
            <label htmlFor="profile-name">Display name</label>
            <input
              id="profile-name"
              type="text"
              value={name}
              maxLength={40}
              onChange={(event) => {
                setName(event.target.value)
                if (error) setError('')
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'profile-name-error' : undefined}
            />
            {error && (
              <p id="profile-name-error" className="field__error" role="alert">
                {error}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="profile-email">Email address</label>
            <input id="profile-email" type="email" value={profile.email} readOnly />
            <p className="field__hint">Your email is used for sign-in and cannot be changed here.</p>
          </div>

          <div className="field">
            <label htmlFor="profile-bio">A little about you</label>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={160}
              placeholder="Tea drinker, list maker, weekend hiker."
              value={bio}
              onChange={(event) => setBio(event.target.value)}
            />
          </div>

          <fieldset className="field field--plain">
            <legend>Avatar colour</legend>
            <div className="avatar-colors">
              {AVATAR_COLORS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`avatar-color avatar-color--${option}`}
                  aria-pressed={color === option}
                  onClick={() => setColor(option)}
                >
                  <span className="avatar-color__dot" aria-hidden="true" />
                  {COLOR_LABEL[option]}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="profile-form__actions">
            <button type="submit" className="button button--primary">
              Save profile
            </button>
            <span className="inline-note" role="status" aria-live="polite">
              {feedback}
            </span>
          </div>
        </form>

        <div className="profile-side">
          <section className="panel-card" aria-labelledby="glance-heading">
            <h2 id="glance-heading">At a glance</h2>
            <dl className="glance">
              <div>
                <dt>Tasks completed</dt>
                <dd>{done}</dd>
              </div>
              <div>
                <dt>Groups</dt>
                <dd>{groups.length}</dd>
              </div>
              <div>
                <dt>Shared tasks open</dt>
                <dd>{sharedOpen}</dd>
              </div>
              <div>
                <dt>Member since</dt>
                <dd>{memberSince}</dd>
              </div>
            </dl>
          </section>

          <section className="panel-card" aria-labelledby="appearance-heading">
            <h2 id="appearance-heading">Appearance</h2>
            <p className="panel-card__text">
              Currently using the <strong>{theme}</strong> theme. The app starts light and remembers
              your choice.
            </p>
            <button type="button" className="button button--soft" onClick={onToggleTheme}>
              <span aria-hidden="true">{theme === 'dark' ? '☀️' : '🌙'}</span>
              Switch to {theme === 'dark' ? 'light' : 'dark'} theme
            </button>
          </section>

          <section className="panel-card panel-card--danger">
            <h2>Sign out</h2>
            <p className="panel-card__text">
              Your tasks and groups stay saved in this browser for the next time you sign in.
            </p>
            <button type="button" className="button button--coral" onClick={onSignOut}>
              Sign out of {profile.email}
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}
