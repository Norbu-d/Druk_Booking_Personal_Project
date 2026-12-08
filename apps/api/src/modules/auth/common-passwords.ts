/**
 * Small deny-list of the most common passwords that pass the length rule.
 * Phase 8 may swap this for a larger list or a k-anonymity breach check.
 */
export const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  '12345678', '123456789', '1234567890', 'password', 'password1', 'password123', 'qwertyuiop', 'qwerty123',
  '11111111', '00000000', '88888888', 'iloveyou', 'abcd1234', '1q2w3e4r', '1qaz2wsx', 'asdfghjkl',
  'sunshine', 'princess', 'football', 'baseball', 'welcome1', 'letmein1', 'admin123', 'superman',
  'trustno1', 'passw0rd', 'p@ssw0rd', 'qwerty12', 'zaq12wsx', 'dragon12', 'monkey12', 'bhutan123',
  'thimphu123', 'druk1234', 'drukbooking',
]);
