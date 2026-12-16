import { z } from 'zod'

/** What the visitor wants from the association, chosen in the join form on /despre. */
export const messageInterests = [
  { value: 'volunteer', label: 'Vreau să fiu voluntar' },
  { value: 'participate', label: 'Vreau să particip la evenimente' },
  { value: 'idea', label: 'Am o idee sau un parteneriat' },
] as const

export type MessageInterest = typeof messageInterests[number]['value']

export const contactMessageSchema = z.object({
  name: z.string().trim().min(2, 'Scrie-ne numele tău.').max(120, 'Numele este prea lung.'),
  email: z.string().trim().toLowerCase().max(200).email('Verifică adresa de e-mail.'),
  interest: z.enum(messageInterests.map(item => item.value) as [MessageInterest, ...MessageInterest[]], { message: 'Alege ce te interesează.' }),
  message: z.string().trim().min(10, 'Spune-ne câteva cuvinte (minimum 10 caractere).').max(2000, 'Mesajul poate avea cel mult 2000 de caractere.'),
  /** Honeypot: hidden from people, filled in by bots. */
  website: z.string().max(200).optional().default(''),
}).strict()

export type ContactMessageInput = z.infer<typeof contactMessageSchema>

export function interestLabel(value: string) {
  return messageInterests.find(item => item.value === value)?.label ?? value
}

/** First error per field, for the form to show under each control. */
export function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form')
    errors[key] ??= issue.message
  }
  return errors
}
