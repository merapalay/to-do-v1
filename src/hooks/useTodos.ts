import { useCallback, useEffect, useState } from 'react'
import { createId, isoDate } from '../lib/data'
import type { Priority, Todo, TodoPatch } from '../types'

const PRIORITIES = new Set(['low', 'medium', 'high'])

function storageKey(email: string): string {
  return `to-do.v1.${email.toLowerCase()}`
}

function isTodo(value: unknown): value is Todo {
  if (typeof value !== 'object' || value === null) return false
  const todo = value as Record<string, unknown>
  return (
    typeof todo.id === 'string' &&
    typeof todo.text === 'string' &&
    typeof todo.done === 'boolean' &&
    typeof todo.createdAt === 'number' &&
    typeof todo.priority === 'string' &&
    PRIORITIES.has(todo.priority) &&
    (todo.dueDate === null || typeof todo.dueDate === 'string')
  )
}

function starterTodos(): Todo[] {
  const now = Date.now()
  return [
    {
      id: createId(),
      text: 'Double-click a task to rename it',
      done: false,
      dueDate: isoDate(0),
      priority: 'medium',
      createdAt: now,
    },
    {
      id: createId(),
      text: 'Drag the ⠿ handle to reorder the list',
      done: false,
      dueDate: isoDate(2),
      priority: 'high',
      createdAt: now - 1,
    },
    {
      id: createId(),
      text: 'Open Groups and say hi to the Weekend Crew 🌿',
      done: false,
      dueDate: null,
      priority: 'low',
      createdAt: now - 2,
    },
    {
      id: createId(),
      text: 'Check off your very first task',
      done: true,
      dueDate: null,
      priority: 'low',
      createdAt: now - 3,
    },
  ]
}

function loadTodos(email: string): Todo[] {
  try {
    const raw = localStorage.getItem(storageKey(email))
    if (raw === null) return starterTodos()
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isTodo) : []
  } catch {
    return starterTodos()
  }
}

export function useTodos(email: string) {
  const [todos, setTodos] = useState<Todo[]>(() => loadTodos(email))

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(email), JSON.stringify(todos))
    } catch {
      // Storage unavailable (private mode / quota): keep working in memory.
    }
  }, [email, todos])

  const addTodo = useCallback((text: string, dueDate: string | null, priority: Priority) => {
    const trimmed = text.trim()
    if (!trimmed) return
    setTodos((prev) => [
      {
        id: createId(),
        text: trimmed,
        done: false,
        dueDate,
        priority,
        createdAt: Date.now(),
      },
      ...prev,
    ])
  }, [])

  const toggleTodo = useCallback((id: string) => {
    setTodos((prev) => prev.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)))
  }, [])

  const deleteTodo = useCallback((id: string) => {
    setTodos((prev) => prev.filter((todo) => todo.id !== id))
  }, [])

  const updateTodo = useCallback((id: string, patch: TodoPatch) => {
    setTodos((prev) => prev.map((todo) => (todo.id === id ? { ...todo, ...patch } : todo)))
  }, [])

  const moveTodo = useCallback((draggedId: string, targetId: string) => {
    setTodos((prev) => {
      if (draggedId === targetId) return prev
      const from = prev.findIndex((todo) => todo.id === draggedId)
      const to = prev.findIndex((todo) => todo.id === targetId)
      if (from === -1 || to === -1) return prev

      const next = [...prev]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }, [])

  const clearCompleted = useCallback(() => {
    setTodos((prev) => prev.filter((todo) => !todo.done))
  }, [])

  return {
    todos,
    addTodo,
    toggleTodo,
    deleteTodo,
    updateTodo,
    moveTodo,
    clearCompleted,
  }
}
