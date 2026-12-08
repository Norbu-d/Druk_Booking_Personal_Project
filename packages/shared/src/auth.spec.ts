import { loginSchema, registerSchema } from './auth';

describe('auth schemas', () => {
  it('normalizes email to lowercase and trims', () => {
    expect(loginSchema.parse({ email: '  Pema@Example.BT ', password: 'x' }).email).toBe('pema@example.bt');
  });

  it('rejects short passwords and bad phones', () => {
    const base = { fullName: 'Pema Dorji', email: 'pema@example.bt', password: 'longenough' };
    expect(registerSchema.safeParse({ ...base, password: 'short' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, phone: '17123456' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, phone: '+97517123456' }).success).toBe(true);
  });
});
