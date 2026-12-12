import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

function dataDir() {
  return process.env.DATA_DIR || path.join(process.cwd(), 'data')
}

function hashEmail(value) {
  if (typeof value !== 'string' || !value) return ''
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex').slice(0, 16)
}

function safeIp(value) {
  if (typeof value !== 'string' || !value) return ''
  // Keep enough for abuse investigation without storing a full address.
  return value.includes(':') ? value.split(':').slice(0, 4).join(':') : value.replace(/\.\d+$/, '.0')
}

/**
 * Append-only security log. Never pass secrets, raw emails, tokens, codes,
 * passwords, or task content in `details`.
 */
export function audit(event, req, details = {}) {
  try {
    const entry = {
      at: new Date().toISOString(),
      event,
      requestId: req?.id || '',
      emailHash: hashEmail(details.email),
      ip: safeIp(req?.ip || ''),
      userAgent: String(req?.headers?.['user-agent'] || '').slice(0, 200),
      ...details,
    }
    delete entry.email
    const target = path.join(dataDir(), 'audit.log')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.appendFileSync(target, `${JSON.stringify(entry)}\n`, 'utf8')
  } catch (error) {
    console.error('[audit] could not write event:', error.message)
  }
}
