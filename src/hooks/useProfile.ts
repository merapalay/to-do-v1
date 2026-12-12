import { useCallback, useEffect, useState } from 'react'
import { avatarColorFor } from '../lib/data'
import { isProfile } from '../lib/validate'
import type { AvatarColor, GroupMember } from '../types'

export interface Profile {
  email: string
  name: string
  bio: string
  color: AvatarColor
  createdAt: number
}

const PROFILES_KEY = 'to-do.profiles.v1'

function loadProfiles(): Record<string, Profile> {
  try {
    const raw = localStorage.getItem(PROFILES_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return {}
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(
        ([key, value]) => typeof key === 'string' && isProfile(value),
      ),
    ) as Record<string, Profile>
  } catch {
    return {}
  }
}

function nameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? 'Friend'
  const cleaned = local.replace(/[._-]+/g, ' ').trim()
  if (!cleaned) return 'Friend'
  return cleaned.replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function createProfile(email: string): Profile {
  return {
    email,
    name: nameFromEmail(email),
    bio: '',
    color: avatarColorFor(email),
    createdAt: Date.now(),
  }
}

export function memberFromProfile(profile: Profile, role: GroupMember['role']): GroupMember {
  return {
    id: `member_${profile.email}`,
    name: profile.name,
    email: profile.email,
    role,
    color: profile.color,
    joinedAt: profile.createdAt,
  }
}

export function useProfile(email: string) {
  const [profiles, setProfiles] = useState<Record<string, Profile>>(() => {
    const all = loadProfiles()
    return all[email] ? all : { ...all, [email]: createProfile(email) }
  })

  useEffect(() => {
    try {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles))
    } catch {
      // Storage unavailable: keep working in memory.
    }
  }, [profiles])

  const profile = profiles[email] ?? createProfile(email)

  const updateProfile = useCallback(
    (patch: Partial<Pick<Profile, 'name' | 'bio' | 'color'>>) => {
      setProfiles((prev) => {
        const current = prev[email] ?? createProfile(email)
        const safe: Partial<Profile> = {}
        if (typeof patch.name === 'string' && patch.name.trim()) {
          safe.name = patch.name.trim().slice(0, 40)
        }
        if (typeof patch.bio === 'string') safe.bio = patch.bio.trim().slice(0, 160)
        if (patch.color) safe.color = patch.color
        return { ...prev, [email]: { ...current, ...safe } }
      })
    },
    [email],
  )

  return { profile, updateProfile }
}
