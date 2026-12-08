import { useEffect, useRef, useState } from 'react'
import type { DragEvent, KeyboardEvent } from 'react'
import { describeDue } from '../lib/date'
import { PRIORITY_LABEL } from '../types'
import type { AvatarColor, Todo, TodoPatch } from '../types'

interface TodoItemProps {
  todo: Todo
  assignee?: { name: string; color: AvatarColor } | null
  armed: boolean
  dragging: boolean
  dragOver: boolean
  onArm: () => void
  onDisarm: () => void
  onDragStart: () => void
  onDragEnd: () => void
  onDragOver: (event: DragEvent<HTMLLIElement>) => void
  onDragLeave: (event: DragEvent<HTMLLIElement>) => void
  onDrop: (event: DragEvent<HTMLLIElement>) => void
  onToggle: (id: string) => void
  onDelete: (id: string) => void
  onUpdate: (id: string, patch: TodoPatch) => void
}

export function TodoItem({
  todo,
  assignee,
  armed,
  dragging,
  dragOver,
  onArm,
  onDisarm,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onToggle,
  onDelete,
  onUpdate,
}: TodoItemProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(todo.text)
  const [leaving, setLeaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const skipBlur = useRef(false)
  const removeTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (removeTimer.current !== null) window.clearTimeout(removeTimer.current)
    }
  }, [])

  useEffect(() => {
    if (!editing) return
    const input = inputRef.current
    input?.focus()
    input?.select()
  }, [editing])

  function startEditing() {
    setDraft(todo.text)
    skipBlur.current = false
    setEditing(true)
  }

  function commit() {
    if (skipBlur.current) {
      skipBlur.current = false
      return
    }

    const text = draft.trim()
    if (text && text !== todo.text) {
      onUpdate(todo.id, { text })
    }
    setEditing(false)
  }

  function cancel() {
    skipBlur.current = true
    setEditing(false)
  }

  function handleEditKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      commit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      cancel()
    }
  }

  function requestDelete() {
    if (leaving) return
    setLeaving(true)
    removeTimer.current = window.setTimeout(() => onDelete(todo.id), 180)
  }

  const due = todo.dueDate ? describeDue(todo.dueDate) : null
  const isOverdue = due?.state === 'overdue' && !todo.done

  const classes = [
    'todo-item',
    `todo-item--${todo.priority}`,
    todo.done ? 'todo-item--done' : '',
    editing ? 'todo-item--editing' : '',
    dragging ? 'todo-item--dragging' : '',
    dragOver ? 'todo-item--drag-over' : '',
    leaving ? 'todo-item--leaving' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <li
      className={classes}
      aria-label={todo.text}
      draggable={armed || undefined}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', todo.id)
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <button
        type="button"
        className="todo-item__handle"
        aria-label={`Reorder “${todo.text}”`}
        title="Drag to reorder"
        onPointerDown={onArm}
        onPointerUp={onDisarm}
        onPointerCancel={onDisarm}
      >
        <span aria-hidden="true">⠿</span>
      </button>

      <label className="todo-check">
        <input
          type="checkbox"
          className="todo-check__input"
          checked={todo.done}
          onChange={() => onToggle(todo.id)}
        />
        <span className="todo-check__box" aria-hidden="true">
          <svg viewBox="0 0 16 16">
            <path
              d="M3.5 8.5l3 3 6-7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="sr-only">{todo.done ? 'Mark as not done' : 'Mark as done'}</span>
      </label>

      <div className="todo-item__body">
        {editing ? (
          <input
            ref={inputRef}
            className="todo-item__edit"
            value={draft}
            maxLength={200}
            aria-label="Edit task"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleEditKeyDown}
            onBlur={commit}
          />
        ) : (
          <span className="todo-item__text" title="Double-click to edit" onDoubleClick={startEditing}>
            {todo.text}
          </span>
        )}

        <div className="todo-item__meta">
          <span className={`priority-pill priority-pill--${todo.priority}`}>
            {PRIORITY_LABEL[todo.priority]}
          </span>
          {due && (
            <span
              className={`due-badge due-badge--${isOverdue ? 'overdue' : due.state}`}
              title={due.full}
            >
              <span aria-hidden="true">🗓</span> {due.label}
            </span>
          )}
          {assignee && (
            <span className="assignee-pill" title={`Assigned to ${assignee.name}`}>
              <span
                className={`assignee-pill__dot assignee-pill__dot--${assignee.color}`}
                aria-hidden="true"
              />
              {assignee.name}
            </span>
          )}
        </div>
      </div>

      <div className="todo-item__actions">
        <button
          type="button"
          className="icon-button icon-button--small"
          onClick={startEditing}
          aria-label={`Edit “${todo.text}”`}
          title="Edit"
        >
          <span aria-hidden="true">✎</span>
        </button>
        <button
          type="button"
          className="icon-button icon-button--small icon-button--danger"
          onClick={requestDelete}
          disabled={leaving}
          aria-label={`Delete “${todo.text}”`}
          title="Delete"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
    </li>
  )
}
