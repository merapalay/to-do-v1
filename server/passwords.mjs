import crypto from 'node:crypto'
import { config } from './config.mjs'

const COMMON_PASSWORDS = new Set([
  '123456789012',
  '1234567890123',
  'password1234',
  'password12345',
  'qwertyuiop12',
  'qwertyuiop123',
  'letmein12345',
  'iloveyou1234',
  'adminadmin12',
  'welcome12345',
  'correcthorsebatterystaple',
])

/**
 * Checks Have I Been Pwned with k-anonymity (only the first five SHA-1
 * characters leave the server). Network failures fail open so a Pwned
 * outage cannot lock everyone out of their account.
 */
export async function isBreachedPassword(password) {
  const value = String(password)
  if (COMMON_PASSWORDS.has(value.toLowerCase())) return true
  if (!config.hibpEnabled) return false

  const digest = crypto.createHash('sha1').update(value).digest('hex').toUpperCase()
  const prefix = digest.slice(0, 5)
  const suffix = digest.slice(5)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 3000)
  try {
    const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: {
        'Add-Padding': 'true',
        'User-Agent': 'TO_DO_v1 password check',
      },
      signal: controller.signal,
    })
    if (!response.ok) return false
    const body = await response.text()
    for (const line of body.split('\n')) {
      const [hashSuffix, count] = line.trim().split(':')
      if (hashSuffix === suffix && Number(count) > 0) return true
    }
    return false
  } catch (error) {
    console.warn('[passwords] breach check unavailable:', error.message)
    return false
  } finally {
    clearTimeout(timer)
  }
}
