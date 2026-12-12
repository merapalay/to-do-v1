import { z } from 'zod'
import { isValidEmail } from './store.mjs'

const email = z
  .string()
  .max(254)
  .transform((value) => value.trim().toLowerCase())
  .refine(isValidEmail, 'Enter a valid email address.')

export const requestCodeSchema = z.strictObject({
  email,
  mode: z.enum(['link', 'code']).optional(),
})

export const verifyCodeSchema = z.strictObject({
  email,
  code: z
    .string()
    .max(12)
    .transform((value) => value.replace(/\s+/g, ''))
    .refine((value) => /^\d{6}$/.test(value), 'Enter the six-digit code.'),
})

export const magicTokenSchema = z.strictObject({
  token: z
    .string()
    .min(20)
    .max(200)
    .regex(/^[A-Za-z0-9_-]+$/, 'Invalid sign-in link.'),
})

export const passwordSignInSchema = z.strictObject({
  email,
  password: z.string().min(1).max(200),
})

export const setPasswordSchema = z.strictObject({
  password: z.string().min(12, 'Use at least 12 characters.').max(200),
  currentPassword: z.string().max(200).optional(),
})

export const deleteAccountSchema = z.strictObject({
  confirm: z.literal('DELETE'),
  password: z.string().max(200).optional(),
})

export function parseBody(schema, body) {
  const result = schema.safeParse(body)
  if (!result.success) {
    return { ok: false, error: 'Check the details and try again.' }
  }
  return { ok: true, data: result.data }
}
