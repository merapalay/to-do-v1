import type { Filter } from '../types'

interface Counts {
  all: number
  active: number
  done: number
}

interface FilterBarProps {
  filter: Filter
  counts: Counts
  onFilter: (filter: Filter) => void
  onClearCompleted: () => void
}

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'done', label: 'Done' },
]

export function FilterBar({ filter, counts, onFilter, onClearCompleted }: FilterBarProps) {
  return (
    <div className="filter-bar">
      <div className="filter-tabs" role="group" aria-label="Filter tasks">
        {FILTERS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            className={`filter-tab${filter === value ? ' filter-tab--active' : ''}`}
            aria-pressed={filter === value}
            onClick={() => onFilter(value)}
          >
            {label}
            <span className="filter-tab__count">{counts[value]}</span>
          </button>
        ))}
      </div>

      {counts.done > 0 && (
        <button type="button" className="clear-completed" onClick={onClearCompleted}>
          Clear done
        </button>
      )}
    </div>
  )
}
