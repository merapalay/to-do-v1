import type { Filter } from '../types'

interface EmptyStateProps {
  filter: Filter
  total: number
  context?: 'personal' | 'group'
}

const PERSONAL_COPY: Record<Filter, { emoji: string; title: string; body: string }> = {
  all: {
    emoji: '🌈',
    title: 'Your list is a blank canvas',
    body: 'Add your first task above — big or small, it all counts.',
  },
  active: {
    emoji: '🎉',
    title: 'Nothing left to do',
    body: 'Every task is checked off. Go enjoy the free time.',
  },
  done: {
    emoji: '🌱',
    title: 'Nothing finished yet',
    body: 'Check off a task and it will show up here.',
  },
}

const GROUP_COPY: Record<Filter, { emoji: string; title: string; body: string }> = {
  all: {
    emoji: '🤝',
    title: 'No shared tasks yet',
    body: 'Add the first task above and assign it to a friend.',
  },
  active: {
    emoji: '✅',
    title: 'The group is all caught up',
    body: 'Every shared task is done. Time for a high five.',
  },
  done: {
    emoji: '🌱',
    title: 'Nothing finished yet',
    body: 'Check off a shared task and it will show up here.',
  },
}

export function EmptyState({ filter, total, context = 'personal' }: EmptyStateProps) {
  const copy =
    context === 'group' ? GROUP_COPY[filter] : total === 0 ? PERSONAL_COPY.all : PERSONAL_COPY[filter]

  return (
    <div className="empty-state">
      <span className="empty-state__emoji" aria-hidden="true">
        {copy.emoji}
      </span>
      <h2>{copy.title}</h2>
      <p>{copy.body}</p>
    </div>
  )
}
