interface ProgressRingProps {
  done: number
  total: number
  size?: 'sm' | 'md' | 'lg'
  label?: string
}

const RADIUS = 24
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export function ProgressRing({ done, total, size = 'md', label }: ProgressRingProps) {
  const ratio = total === 0 ? 0 : done / total
  const percent = Math.round(ratio * 100)
  const allDone = total > 0 && done === total

  return (
    <div
      className={`progress-ring progress-ring--${size}${allDone ? ' progress-ring--complete' : ''}`}
      role="img"
      aria-label={label ?? (total === 0 ? 'No tasks yet' : `${done} of ${total} tasks done`)}
    >
      <svg viewBox="0 0 60 60" aria-hidden="true">
        <circle className="progress-ring__track" cx="30" cy="30" r={RADIUS} />
        <circle
          className="progress-ring__value"
          cx="30"
          cy="30"
          r={RADIUS}
          style={{
            strokeDasharray: CIRCUMFERENCE,
            strokeDashoffset: CIRCUMFERENCE * (1 - ratio),
          }}
        />
      </svg>
      <span className="progress-ring__label">{percent}%</span>
    </div>
  )
}
