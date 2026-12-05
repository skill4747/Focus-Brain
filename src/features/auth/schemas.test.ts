import { describe, expect, it } from 'vitest';
import { registerSchema, resetSchema } from './schemas';
import { contactSchema } from '@/features/public/ContactPage';

const base = { fullName: 'Test Student', email: 'student@example.com', phone: '', password: 'abcdef12', confirmPassword: 'abcdef12', acceptTerms: true as const };

describe('auth schemas', () => {
  it('accepts a valid registration', () => {
    expect(registerSchema.safeParse(base).success).toBe(true);
  });
  it('requires matching passwords, a number and accepted terms', () => {
    expect(registerSchema.safeParse({ ...base, confirmPassword: 'x' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: 'abcdefgh', confirmPassword: 'abcdefgh' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, acceptTerms: false }).success).toBe(false);
  });
  it('has no role field: registration cannot request staff access', () => {
    const parsed = registerSchema.parse({ ...base, role: 'admin' } as typeof base);
    expect(parsed).not.toHaveProperty('role');
  });
  it('validates password reset', () => {
    expect(resetSchema.safeParse({ password: 'newpass99', confirmPassword: 'newpass99' }).success).toBe(true);
  });
});

describe('contact schema', () => {
  it('rejects an invalid email and a too-short message', () => {
    const r = contactSchema.safeParse({ fullName: 'A Person', email: 'nope', phone: '', subject: 'Hello', message: 'short', website: '' });
    expect(r.success).toBe(false);
  });
});
