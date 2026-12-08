const DAY_MS = 86_400_000

export type DueState = 'overdue' | 'today' | 'tomorrow' | 'upcoming'

export interface DueInfo {
  label: string
  state: DueState
  full: string
}

/** Parses a YYYY-MM-DD string as a local calendar date (no UTC drift). */
function parseDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null

  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(date.getTime()) ? null : date
}

export function describeDue(value: string): DueInfo | null {
  const date = parseDate(value)
  if (!date) return null

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const diffDays = Math.round((date.getTime() - today.getTime()) / DAY_MS)
  const full = date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  if (diffDays < 0) {
    const days = Math.abs(diffDays)
    return { label: days === 1 ? '1 day overdue' : `${days} days overdue`, state: 'overdue', full }
  }
  if (diffDays === 0) {
    return { label: 'Today', state: 'today', full }
  }
  if (diffDays === 1) {
    return { label: 'Tomorrow', state: 'tomorrow', full }
  }

  return {
    label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    state: 'upcoming',
    full,
  }
}
