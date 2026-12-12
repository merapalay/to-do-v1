import type { AvatarColor, Group, Todo } from '../types'
import type { Profile } from '../hooks/useProfile'

const PROFILES_KEY = 'to-do.profiles.v1'
const GROUPS_KEY = 'to-do.groups.v1'
const THEME_KEY = 'to-do.theme.v2'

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

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage may be unavailable; callers keep working in memory.
  }
}

export interface LocalAccountExport {
  profile: Profile | null
  tasks: Todo[]
  groups: Group[]
  theme: string | null
}

export function exportLocalAccountData(email: string): LocalAccountExport {
  const profiles = readJson<Record<string, Profile>>(PROFILES_KEY, {})
  const groups = readJson<Group[]>(GROUPS_KEY, [])
  const tasks = readJson<Todo[]>(`to-do.v1.${email.toLowerCase()}`, [])
  let theme: string | null = null
  try {
    theme = localStorage.getItem(THEME_KEY)
  } catch {
    theme = null
  }
  return {
    profile: profiles[email] ?? null,
    tasks: Array.isArray(tasks) ? tasks : [],
    groups: Array.isArray(groups)
      ? groups.filter((group) => group?.members?.some((member) => member.email === email))
      : [],
    theme,
  }
}

/**
 * Removes local data for a deleted account, including membership in groups
 * stored in this browser. Shared groups with other members stay, but ownership
 * is handed to the next member.
 */
export function clearLocalAccountData(email: string): void {
  try {
    localStorage.removeItem(`to-do.v1.${email.toLowerCase()}`)
    localStorage.removeItem('to-do.session')
    localStorage.removeItem('to-do.session.v2')
  } catch {
    // Ignore unavailable storage.
  }

  const profiles = readJson<Record<string, Profile>>(PROFILES_KEY, {})
  if (profiles[email]) {
    delete profiles[email]
    writeJson(PROFILES_KEY, profiles)
  }

  const groups = readJson<Group[]>(GROUPS_KEY, [])
  if (!Array.isArray(groups)) return

  const cleaned: Group[] = []
  for (const group of groups) {
    if (!Array.isArray(group?.members)) continue
    const removed = group.members.filter((member) => member.email === email)
    if (removed.length === 0) {
      cleaned.push(group)
      continue
    }
    const members = group.members.filter((member) => member.email !== email)
    if (members.length === 0) continue
    if (!members.some((member) => member.role === 'owner')) {
      members[0] = { ...members[0], role: 'owner' }
    }
    const removedIds = new Set(removed.map((member) => member.id))
    const tasks = group.tasks.map((task) =>
      task.assigneeId && removedIds.has(task.assigneeId) ? { ...task, assigneeId: null } : task,
    )
    cleaned.push({ ...group, members, tasks })
  }
  writeJson(GROUPS_KEY, cleaned)
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

