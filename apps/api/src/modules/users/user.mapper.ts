import type { PublicUser } from '@druk/shared';

/** Prisma select for the public user shape: password_hash and internal fields are never loaded into responses. */
export const publicUserSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  isVerified: true,
  avatarUrl: true,
  createdAt: true,
} as const;

export function toPublicUser(user: {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: PublicUser['role'];
  isVerified: boolean;
  avatarUrl: string | null;
  createdAt: Date;
}): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isVerified: user.isVerified,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt.toISOString(),
  };
}
