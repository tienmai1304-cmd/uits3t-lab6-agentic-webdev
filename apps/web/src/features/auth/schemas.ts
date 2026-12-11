import { z } from 'zod';

/** Runtime contract for the sign-in form (Exercise 0.1). */
export const CredentialsSchema = z.object({
  email: z.email({ error: 'Enter a valid email address' }),
  password: z.string().min(8, { error: 'Password must be at least 8 characters' }),
});
export type Credentials = z.infer<typeof CredentialsSchema>;

/** Registration adds a public username and a password confirmation. */
export const RegistrationSchema = CredentialsSchema.extend({
  username: z
    .string()
    .trim()
    .min(3, { error: 'Username needs at least 3 characters' })
    .max(24, { error: 'Username is limited to 24 characters' })
    .regex(/^[a-z0-9_]+$/i, { error: 'Use letters, numbers or underscore only' }),
  confirmPassword: z.string(),
}).refine((v) => v.password === v.confirmPassword, {
  path: ['confirmPassword'],
  error: 'Passwords do not match',
});
export type Registration = z.infer<typeof RegistrationSchema>;

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

/** Flattens a Zod error into one message per field for inline form rendering. */
export function toFieldErrors<T>(error: z.ZodError<T>): FieldErrors<T> {
  const out: FieldErrors<T> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as keyof T | undefined;
    if (key !== undefined && out[key] === undefined) out[key] = issue.message;
  }
  return out;
}
