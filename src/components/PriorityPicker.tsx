import { useId } from 'react'
import { PRIORITIES, PRIORITY_LABEL } from '../types'
import type { Priority } from '../types'

interface PriorityPickerProps {
  value: Priority
  onChange: (value: Priority) => void
  label?: string
}

export function PriorityPicker({ value, onChange, label = 'Priority' }: PriorityPickerProps) {
  const groupName = useId()

  return (
    <div className="priority-picker" role="group" aria-label={label}>
      {PRIORITIES.map((priority) => (
        <label key={priority} className={`priority-chip priority-chip--${priority}`}>
          <input
            type="radio"
            name={groupName}
            value={priority}
            checked={value === priority}
            onChange={() => onChange(priority)}
          />
          <span className="priority-chip__dot" aria-hidden="true" />
          {PRIORITY_LABEL[priority]}
        </label>
      ))}
    </div>
  )
}
