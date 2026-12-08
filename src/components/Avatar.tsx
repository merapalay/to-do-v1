import type { AvatarColor } from '../types'

interface AvatarProps {
  name: string
  color?: AvatarColor
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  title?: string
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const letters = parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '')
  return letters.join('') || '?'
}

export function Avatar({ name, color = 'green', size = 'md', title }: AvatarProps) {
  return (
    <span
      className={`avatar avatar--${color} avatar--${size}`}
      title={title ?? name}
      aria-hidden={title === undefined ? true : undefined}
    >
      {initials(name)}
    </span>
  )
}
