import { describe, expect, it } from 'vitest';
import { CredentialsSchema, RegistrationSchema, toFieldErrors } from './schemas';

describe('CredentialsSchema', () => {
  it('accepts a valid email and 8+ char password', () => {
    expect(CredentialsSchema.safeParse({ email: 'a@uit.edu.vn', password: '12345678' }).success).toBe(true);
  });

  it('rejects malformed email and short password with field messages', () => {
    const r = CredentialsSchema.safeParse({ email: 'nope', password: '123' });
    expect(r.success).toBe(false);
    if (r.success) return;
    const errs = toFieldErrors(r.error);
    expect(errs.email).toMatch(/valid email/);
    expect(errs.password).toMatch(/8 characters/);
  });
});

describe('RegistrationSchema', () => {
  const base = { email: 'a@uit.edu.vn', password: '12345678', confirmPassword: '12345678', username: 'tien_01' };

  it('accepts a valid registration', () => {
    expect(RegistrationSchema.safeParse(base).success).toBe(true);
  });

  it('flags mismatched confirmation on confirmPassword', () => {
    const r = RegistrationSchema.safeParse({ ...base, confirmPassword: 'different' });
    expect(r.success).toBe(false);
    if (!r.success) expect(toFieldErrors(r.error).confirmPassword).toBe('Passwords do not match');
  });

  it('rejects usernames with spaces or symbols', () => {
    const r = RegistrationSchema.safeParse({ ...base, username: 'bad name!' });
    expect(r.success).toBe(false);
  });
});
