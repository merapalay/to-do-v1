import type { AvatarColor } from '../types'

/** Creates a unique id, with a fallback for browsers without randomUUID. */
export function createId(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

/** Returns a local calendar date (YYYY-MM-DD) offset by the given number of days. */
export function isoDate(offsetDays = 0): string {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export const AVATAR_COLORS: readonly AvatarColor[] = ['green', 'coral', 'blue', 'amber', 'violet']

/** Picks a stable avatar colour from an email or name. */
export function avatarColorFor(seed: string): AvatarColor {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}
