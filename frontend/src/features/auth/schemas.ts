import { z } from 'zod'

// As regras espelham as do backend (RegisterInput, ResetRequestInput e ResetConfirmInput).
const email = z.email('Email inválido.').max(180, 'O email é demasiado longo.')
const password = z
  .string()
  .min(12, 'Usa pelo menos 12 caracteres.')
  .max(4096, 'A palavra-passe é demasiado longa.')

export const loginSchema = z.object({
  email: z.email('Email inválido.'),
  password: z.string().min(1, 'Indica a palavra-passe.'),
  rememberMe: z.boolean(),
})

// A moeda base não é pedida: a API usa EUR por omissão.
export const registerSchema = z.object({
  name: z.string().max(100, 'O nome é demasiado longo.'),
  email,
  password,
  timezone: z.string().min(1, 'Indica o fuso horário.'),
  locale: z.string().min(2),
})

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Indica a palavra-passe.'),
})

export const forgotSchema = z.object({ email })

export const resetSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As duas palavras-passe não são iguais.',
  })

export type LoginValues = z.infer<typeof loginSchema>
export type RegisterValues = z.infer<typeof registerSchema>
export type DeleteAccountValues = z.infer<typeof deleteAccountSchema>
export type ForgotValues = z.infer<typeof forgotSchema>
export type ResetValues = z.infer<typeof resetSchema>
