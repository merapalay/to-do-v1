import type { AvatarColor, Group, GroupMember, Priority, Todo } from '../types'
import type { Profile } from '../hooks/useProfile'

const PRIORITIES = new Set<Priority>(['low', 'medium', 'high'])
const COLORS = new Set<AvatarColor>(['green', 'coral', 'blue', 'amber', 'violet'])
const ROLES = new Set<GroupMember['role']>(['owner', 'member'])
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isTodo(value: unknown): value is Todo {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.id.length <= 100 &&
    typeof value.text === 'string' &&
    value.text.length > 0 &&
    value.text.length <= 200 &&
    typeof value.done === 'boolean' &&
    (value.dueDate === null ||
      (typeof value.dueDate === 'string' && DATE_PATTERN.test(value.dueDate))) &&
    typeof value.priority === 'string' &&
    PRIORITIES.has(value.priority as Priority) &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    (value.assigneeId === undefined ||
      value.assigneeId === null ||
      typeof value.assigneeId === 'string')
  )
}

function isMember(value: unknown): value is GroupMember {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    value.name.length > 0 &&
    value.name.length <= 40 &&
    typeof value.email === 'string' &&
    value.email.length <= 254 &&
    typeof value.role === 'string' &&
    ROLES.has(value.role as GroupMember['role']) &&
    typeof value.color === 'string' &&
    COLORS.has(value.color as AvatarColor) &&
    typeof value.joinedAt === 'number'
  )
}

export function isGroup(value: unknown): value is Group {
  if (!isRecord(value)) return false
  if (
    typeof value.id !== 'string' ||
    value.id.length === 0 ||
    typeof value.name !== 'string' ||
    value.name.length === 0 ||
    value.name.length > 40 ||
    typeof value.emoji !== 'string' ||
    value.emoji.length > 12 ||
    typeof value.color !== 'string' ||
    !COLORS.has(value.color as AvatarColor) ||
    typeof value.inviteCode !== 'string' ||
    !/^[A-Z0-9]{4,12}$/.test(value.inviteCode) ||
    typeof value.createdAt !== 'number' ||
    !Array.isArray(value.members) ||
    !Array.isArray(value.tasks)
  ) {
    return false
  }
  return (
    value.members.length <= 100 &&
    value.members.every(isMember) &&
    value.tasks.length <= 5000 &&
    value.tasks.every(isTodo)
  )
}

export function isProfile(value: unknown): value is Profile {
  if (!isRecord(value)) return false
  return (
    typeof value.email === 'string' &&
    value.email.length <= 254 &&
    typeof value.name === 'string' &&
    value.name.length > 0 &&
    value.name.length <= 40 &&
    typeof value.bio === 'string' &&
    value.bio.length <= 160 &&
    typeof value.color === 'string' &&
    COLORS.has(value.color as AvatarColor) &&
    typeof value.createdAt === 'number'
  )
}
