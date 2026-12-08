import { useState } from 'react'
import type { DragEvent } from 'react'
import type { AvatarColor, Filter, Todo, TodoPatch } from '../types'
import { EmptyState } from './EmptyState'
import { TodoItem } from './TodoItem'

interface TodoListProps {
  todos: Todo[]
  total: number
  filter: Filter
  assigneeFor?: (todo: Todo) => { name: string; color: AvatarColor } | null
  emptyContext?: 'personal' | 'group'
  onToggle: (id: string) => void
  onDelete: (id: string) => void
  onUpdate: (id: string, patch: TodoPatch) => void
  onMove: (draggedId: string, targetId: string) => void
}

export function TodoList({
  todos,
  total,
  filter,
  assigneeFor,
  emptyContext = 'personal',
  onToggle,
  onDelete,
  onUpdate,
  onMove,
}: TodoListProps) {
  const [armedId, setArmedId] = useState<string | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)

  if (todos.length === 0) {
    return <EmptyState filter={filter} total={total} context={emptyContext} />
  }

  function endDrag() {
    setArmedId(null)
    setDraggingId(null)
    setOverId(null)
  }

  return (
    <ul className={`todo-list${draggingId ? ' todo-list--dragging' : ''}`}>
      {todos.map((todo) => (
        <TodoItem
          key={todo.id}
          todo={todo}
          assignee={assigneeFor ? assigneeFor(todo) : null}
          armed={armedId === todo.id}
          dragging={draggingId === todo.id}
          dragOver={overId === todo.id && draggingId !== null && draggingId !== todo.id}
          onArm={() => setArmedId(todo.id)}
          onDisarm={() => setArmedId(null)}
          onDragStart={() => {
            setDraggingId(todo.id)
          }}
          onDragEnd={endDrag}
          onDragOver={(event: DragEvent<HTMLLIElement>) => {
            if (!draggingId) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
            if (overId !== todo.id) setOverId(todo.id)
          }}
          onDragLeave={(event: DragEvent<HTMLLIElement>) => {
            const next = event.relatedTarget as Node | null
            if (next && event.currentTarget.contains(next)) return
            setOverId((current) => (current === todo.id ? null : current))
          }}
          onDrop={(event: DragEvent<HTMLLIElement>) => {
            event.preventDefault()
            if (draggingId && draggingId !== todo.id) {
              onMove(draggingId, todo.id)
            }
            endDrag()
          }}
          onToggle={onToggle}
          onDelete={onDelete}
          onUpdate={onUpdate}
        />
      ))}
    </ul>
  )
}
