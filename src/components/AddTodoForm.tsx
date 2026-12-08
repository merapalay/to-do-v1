import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Priority } from '../types'
import { PriorityPicker } from './PriorityPicker'

interface AddTodoFormProps {
  onAdd: (text: string, dueDate: string | null, priority: Priority) => void
}

export function AddTodoForm({ onAdd }: AddTodoFormProps) {
  const [text, setText] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const inputRef = useRef<HTMLInputElement>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return

    onAdd(trimmed, dueDate || null, priority)
    setText('')
    setDueDate('')
    inputRef.current?.focus()
  }

  return (
    <form className="add-form panel" onSubmit={handleSubmit} aria-label="Add a task">
      <div className="add-form__main">
        <label className="sr-only" htmlFor="new-todo">
          New task
        </label>
        <input
          id="new-todo"
          ref={inputRef}
          className="add-form__input"
          type="text"
          placeholder="What needs doing?"
          value={text}
          onChange={(event) => setText(event.target.value)}
          autoComplete="off"
          maxLength={200}
        />
        <button type="submit" className="add-form__submit" disabled={!text.trim()}>
          <span aria-hidden="true">+</span> Add
        </button>
      </div>

      <div className="add-form__options">
        <PriorityPicker value={priority} onChange={setPriority} />

        <label className="date-field">
          <span className="date-field__icon" aria-hidden="true">
            🗓
          </span>
          <span className="sr-only">Due date</span>
          <input
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </label>
      </div>
    </form>
  )
}
