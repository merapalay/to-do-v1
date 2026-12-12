import { useCallback, useEffect, useState } from 'react'
import { avatarColorFor, createId, isoDate } from '../lib/data'
import { isGroup } from '../lib/validate'
import type { AvatarColor, Group, GroupMember, Priority, Todo, TodoPatch } from '../types'

const GROUPS_KEY = 'to-do.groups.v1'
const SAMPLE_CODE = 'SUNNY42'

interface Me {
  name: string
  email: string
  color?: AvatarColor
}

function makeMember(me: Me, role: GroupMember['role']): GroupMember {
  return {
    id: `member_${me.email}`,
    name: me.name,
    email: me.email,
    role,
    color: me.color ?? avatarColorFor(me.email),
    joinedAt: Date.now(),
  }
}

function sampleGroup(me: Me): Group {
  const you = makeMember(me, 'owner')
  const maya: GroupMember = {
    id: 'member_maya',
    name: 'Maya Chen',
    email: 'maya@example.com',
    role: 'member',
    color: 'coral',
    joinedAt: Date.now() - 86_400_000 * 12,
  }
  const leo: GroupMember = {
    id: 'member_leo',
    name: 'Leo Park',
    email: 'leo@example.com',
    role: 'member',
    color: 'blue',
    joinedAt: Date.now() - 86_400_000 * 9,
  }

  const tasks: Todo[] = [
    {
      id: createId(),
      text: 'Plan the Saturday picnic 🧺',
      done: false,
      dueDate: isoDate(2),
      priority: 'high',
      createdAt: Date.now() - 4000,
      assigneeId: you.id,
    },
    {
      id: createId(),
      text: 'Bring the frisbee and a speaker',
      done: false,
      dueDate: isoDate(2),
      priority: 'medium',
      createdAt: Date.now() - 3000,
      assigneeId: maya.id,
    },
    {
      id: createId(),
      text: 'Pick a picnic playlist 🎶',
      done: true,
      dueDate: null,
      priority: 'low',
      createdAt: Date.now() - 2000,
      assigneeId: leo.id,
    },
    {
      id: createId(),
      text: 'Find a shady spot by the lake',
      done: false,
      dueDate: isoDate(3),
      priority: 'low',
      createdAt: Date.now() - 1000,
      assigneeId: null,
    },
  ]

  return {
    id: createId(),
    name: 'Weekend Crew',
    emoji: '🌿',
    color: 'green',
    inviteCode: SAMPLE_CODE,
    createdAt: Date.now() - 86_400_000 * 14,
    members: [you, maya, leo],
    tasks,
  }
}

function loadGroups(me: Me): Group[] {
  try {
    const raw = localStorage.getItem(GROUPS_KEY)
    if (raw === null) return [sampleGroup(me)]
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isGroup).slice(0, 200) : []
  } catch {
    return [sampleGroup(me)]
  }
}

function newInviteCode(groups: Group[]): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let code = ''
    for (let index = 0; index < 6; index += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)]
    }
    if (!groups.some((group) => group.inviteCode === code)) return code
  }
  return `G${Date.now().toString(36).slice(-5).toUpperCase()}`
}

export interface JoinResult {
  ok: boolean
  message: string
  groupId?: string
}

export function useGroups(me: Me) {
  const [groups, setGroups] = useState<Group[]>(() => loadGroups(me))

  useEffect(() => {
    try {
      localStorage.setItem(GROUPS_KEY, JSON.stringify(groups))
    } catch {
      // Storage unavailable: keep working in memory.
    }
  }, [groups])

  // Keep the signed-in member's name in sync with profile edits.
  useEffect(() => {
    setGroups((prev) => {
      let changed = false
      let next = prev.map((group) => {
        const members = group.members.map((member) => {
          if (member.email !== me.email) return member
          const color = me.color ?? member.color
          if (member.name !== me.name || member.color !== color) {
            changed = true
            return { ...member, name: me.name, color }
          }
          return member
        })
        return members === group.members ? group : { ...group, members }
      })
      // Avoid returning a new array when nothing actually changed.
      if (changed) {
        next = [...next]
      }
      return changed ? next : prev
    })
  }, [me.name, me.email, me.color])

  const createGroup = useCallback(
    (name: string, emoji: string, color: Group['color']): string => {
      const trimmed = name.trim()
      const id = createId()
      setGroups((prev) => [
        ...prev,
        {
          id,
          name: trimmed,
          emoji,
          color,
          inviteCode: newInviteCode(prev),
          createdAt: Date.now(),
          members: [makeMember(me, 'owner')],
          tasks: [],
        },
      ])
      return id
    },
    [me],
  )

  const joinGroup = useCallback(
    (code: string): JoinResult => {
      const normalized = code.trim().toUpperCase()
      if (!normalized) return { ok: false, message: 'Enter an invite code first.' }

      const target = groups.find((group) => group.inviteCode === normalized)
      if (!target) return { ok: false, message: 'No group found with that code.' }
      if (target.members.some((member) => member.email === me.email)) {
        return { ok: false, message: 'You are already a member of this group.' }
      }

      const member: GroupMember = {
        id: makeMember(me, 'member').id,
        name: me.name,
        email: me.email,
        role: 'member',
        color: me.color ?? avatarColorFor(me.email),
        joinedAt: Date.now(),
      }

      setGroups((prev) =>
        prev.map((group) =>
          group.id === target.id ? { ...group, members: [...group.members, member] } : group,
        ),
      )
      return { ok: true, message: `Joined ${target.name}!`, groupId: target.id }
    },
    [groups, me],
  )

  const addGroupTask = useCallback(
    (groupId: string, text: string, dueDate: string | null, priority: Priority, assigneeId: string | null) => {
      const trimmed = text.trim().slice(0, 200)
      if (!trimmed) return
      setGroups((prev) =>
        prev.map((group) =>
          group.id === groupId
            ? {
                ...group,
                tasks: [
                  {
                    id: createId(),
                    text: trimmed,
                    done: false,
                    dueDate,
                    priority,
                    createdAt: Date.now(),
                    assigneeId,
                  },
                  ...group.tasks,
                ],
              }
            : group,
        ),
      )
    },
    [],
  )

  const updateGroupTask = useCallback((groupId: string, taskId: string, patch: TodoPatch) => {
    const safe: TodoPatch = {}
    if (typeof patch.text === 'string') safe.text = patch.text.trim().slice(0, 200)
    if (typeof patch.done === 'boolean') safe.done = patch.done
    if (
      patch.dueDate === null ||
      (typeof patch.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(patch.dueDate))
    ) {
      safe.dueDate = patch.dueDate
    }
    if (patch.priority === 'low' || patch.priority === 'medium' || patch.priority === 'high') {
      safe.priority = patch.priority
    }
    if (patch.assigneeId === null || typeof patch.assigneeId === 'string') {
      safe.assigneeId = patch.assigneeId
    }
    setGroups((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? {
              ...group,
              tasks: group.tasks.map((task) => (task.id === taskId ? { ...task, ...safe } : task)),
            }
          : group,
      ),
    )
  }, [])

  const toggleGroupTask = useCallback(
    (groupId: string, taskId: string) => {
      setGroups((prev) =>
        prev.map((group) =>
          group.id === groupId
            ? {
                ...group,
                tasks: group.tasks.map((task) =>
                  task.id === taskId ? { ...task, done: !task.done } : task,
                ),
              }
            : group,
        ),
      )
    },
    [],
  )

  const deleteGroupTask = useCallback((groupId: string, taskId: string) => {
    setGroups((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? { ...group, tasks: group.tasks.filter((task) => task.id !== taskId) }
          : group,
      ),
    )
  }, [])

  const clearCompletedGroupTasks = useCallback((groupId: string) => {
    setGroups((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? { ...group, tasks: group.tasks.filter((task) => !task.done) }
          : group,
      ),
    )
  }, [])

  const moveGroupTask = useCallback((groupId: string, draggedId: string, targetId: string) => {
    setGroups((prev) =>
      prev.map((group) => {
        if (group.id !== groupId || draggedId === targetId) return group
        const from = group.tasks.findIndex((task) => task.id === draggedId)
        const to = group.tasks.findIndex((task) => task.id === targetId)
        if (from === -1 || to === -1) return group
        const tasks = [...group.tasks]
        const [moved] = tasks.splice(from, 1)
        tasks.splice(to, 0, moved)
        return { ...group, tasks }
      }),
    )
  }, [])

  return {
    groups,
    createGroup,
    joinGroup,
    addGroupTask,
    updateGroupTask,
    toggleGroupTask,
    deleteGroupTask,
    clearCompletedGroupTasks,
    moveGroupTask,
  }
}
