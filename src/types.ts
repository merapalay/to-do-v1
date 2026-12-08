export type Priority = 'low' | 'medium' | 'high'

export type Filter = 'all' | 'active' | 'done'

export type AvatarColor = 'green' | 'coral' | 'blue' | 'amber' | 'violet'

export interface Todo {
  id: string
  text: string
  done: boolean
  /** Local calendar date as YYYY-MM-DD, or null when there is no due date. */
  dueDate: string | null
  priority: Priority
  createdAt: number
  /** Group tasks only: the member this task is assigned to. */
  assigneeId?: string | null
}

export type TodoPatch = Partial<Pick<Todo, 'text' | 'done' | 'dueDate' | 'priority' | 'assigneeId'>>

export const PRIORITIES: readonly Priority[] = ['low', 'medium', 'high']

export const PRIORITY_LABEL: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
}

export interface GroupMember {
  id: string
  name: string
  email: string
  role: 'owner' | 'member'
  color: AvatarColor
  joinedAt: number
}

export interface Group {
  id: string
  name: string
  emoji: string
  color: AvatarColor
  inviteCode: string
  createdAt: number
  members: GroupMember[]
  tasks: Todo[]
}
