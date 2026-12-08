import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';
import { COMMON_PASSWORDS } from './common-passwords';

/** OWASP minimum for argon2id (19 MiB, 2 iterations, 1 lane). */
const HASH_OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

@Injectable()
export class PasswordService {
  private dummyHash?: Promise<string>;

  hash(password: string): Promise<string> {
    return argon2.hash(password, HASH_OPTIONS);
  }

  /** Verifies against the stored hash, or a dummy hash when the user does not exist so timing does not reveal it. */
  async verify(storedHash: string | undefined, password: string): Promise<boolean> {
    this.dummyHash ??= argon2.hash('dummy-password-for-timing', HASH_OPTIONS);
    const hash = storedHash ?? (await this.dummyHash);
    try {
      const ok = await argon2.verify(hash, password);
      return ok && storedHash !== undefined;
    } catch {
      return false;
    }
  }

  needsRehash(storedHash: string): boolean {
    return argon2.needsRehash(storedHash, HASH_OPTIONS);
  }

  isCommon(password: string): boolean {
    return COMMON_PASSWORDS.has(password.toLowerCase());
  }
}
