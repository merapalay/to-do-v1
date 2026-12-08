import { useMemo, useState } from 'react'
import type { Filter, Priority, Todo, TodoPatch } from '../types'
import { AddTodoForm } from './AddTodoForm'
import { FilterBar } from './FilterBar'
import { PageHero } from './PageHero'
import { ProgressRing } from './ProgressRing'
import { TodoList } from './TodoList'

interface TasksPageProps {
  todos: Todo[]
  onAdd: (text: string, dueDate: string | null, priority: Priority) => void
  onToggle: (id: string) => void
  onDelete: (id: string) => void
  onUpdate: (id: string, patch: TodoPatch) => void
  onMove: (draggedId: string, targetId: string) => void
  onClearCompleted: () => void
}

export function TasksPage({
  todos,
  onAdd,
  onToggle,
  onDelete,
  onUpdate,
  onMove,
  onClearCompleted,
}: TasksPageProps) {
  const [filter, setFilter] = useState<Filter>('all')

  const counts = useMemo(
    () => ({
      all: todos.length,
      active: todos.filter((todo) => !todo.done).length,
      done: todos.filter((todo) => todo.done).length,
    }),
    [todos],
  )

  const visibleTodos = useMemo(() => {
    if (filter === 'active') return todos.filter((todo) => !todo.done)
    if (filter === 'done') return todos.filter((todo) => todo.done)
    return todos
  }, [todos, filter])

  const allDone = counts.all > 0 && counts.active === 0

  return (
    <div className="page page--narrow">
      <PageHero
        eyebrow="Personal list"
        title="My tasks"
        subtitle={
          allDone
            ? 'All done — nice work! 🎉'
            : counts.all === 0
              ? 'A fresh, empty list ✨'
              : `${counts.active} active · ${counts.done} done`
        }
        aside={<ProgressRing done={counts.done} total={counts.all} size="md" />}
      />

      <AddTodoForm onAdd={onAdd} />

      <FilterBar
        filter={filter}
        counts={counts}
        onFilter={setFilter}
        onClearCompleted={onClearCompleted}
      />

      {allDone && (
        <div className="celebrate" role="status">
          <span className="celebrate__emoji" aria-hidden="true">
            🎉
          </span>
          <div>
            <strong>All done!</strong>
            <span>Every task is checked off. Treat yourself.</span>
          </div>
        </div>
      )}

      <TodoList
        todos={visibleTodos}
        total={counts.all}
        filter={filter}
        emptyContext="personal"
        onToggle={onToggle}
        onDelete={onDelete}
        onUpdate={onUpdate}
        onMove={onMove}
      />

      <p className="app__hint">Drag ⠿ to reorder · double-click a task to edit</p>
    </div>
  )
}
