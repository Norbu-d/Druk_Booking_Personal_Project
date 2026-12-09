/**
 * Seed: creates or promotes the SUPER_ADMIN, and (outside production) sample approved venues.
 * Idempotent: safe to run again. Run after `pnpm build`:
 *   local:    pnpm --filter @druk/api db:seed
 *   Railway:  railway ssh, then: SEED_SUPER_ADMIN_EMAIL=... node dist/scripts/seed.js
 * Env: DATABASE_URL; SEED_SUPER_ADMIN_EMAIL; SEED_SUPER_ADMIN_PASSWORD (only when the account does not exist yet);
 * SEED_SUPER_ADMIN_NAME (optional); SEED_SAMPLE_DATA=true for sample venues (refused when NODE_ENV=production).
 */
import { existsSync } from 'node:fs';
import { emailSchema, passwordSchema } from '@druk/shared';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { PasswordService } from '../modules/auth/password.service';

export interface SeedOptions {
  superAdminEmail?: string;
  superAdminPassword?: string;
  superAdminName?: string;
  sampleData: boolean;
  production: boolean;
}

type Log = (msg: string) => void;

const SAMPLE_PASSWORD = 'sample-owner-password';

/** Clearly fictional venues for local development and demos. */
const SAMPLE_VENUES = [
  { ownerEmail: 'cinema.owner@sample.invalid', venueType: 'CINEMA', name: 'Sample Cinema Thimphu', city: 'Thimphu', location: 'Norzin Lam, Thimphu' },
  { ownerEmail: 'futsal.owner@sample.invalid', venueType: 'FUTSAL', name: 'Sample Futsal Arena', city: 'Thimphu', location: 'Changlimithang, Thimphu' },
  { ownerEmail: 'archery.owner@sample.invalid', venueType: 'ARCHERY', name: 'Sample Archery Ground', city: 'Paro', location: 'Paro town' },
] as const;

export async function runSeed(prisma: PrismaClient, opts: SeedOptions, log: Log = (m) => process.stdout.write(`${m}\n`)): Promise<void> {
  const passwords = new PasswordService();

  if (opts.superAdminEmail) {
    const email = emailSchema.parse(opts.superAdminEmail);
    const existing = await prisma.user.findFirst({
      where: { email, deletedAt: null },
      select: { id: true, role: true, administeredVenue: { select: { id: true } } },
    });
    if (existing?.administeredVenue) throw new Error('That account manages a venue; use a separate account for the super admin');
    let userId: string;
    if (existing) {
      await prisma.user.update({ where: { id: existing.id }, data: { role: 'SUPER_ADMIN', isVerified: true } });
      userId = existing.id;
      log(existing.role === 'SUPER_ADMIN' ? 'Super admin already set up' : 'Existing account promoted to SUPER_ADMIN');
    } else {
      if (!opts.superAdminPassword) throw new Error('No account with that email: set SEED_SUPER_ADMIN_PASSWORD to create it');
      const password = passwordSchema.parse(opts.superAdminPassword);
      if (password.length < 12 || passwords.isCommon(password)) throw new Error('Super admin password: at least 12 characters, not a common password');
      const created = await prisma.user.create({
        data: {
          email,
          fullName: opts.superAdminName ?? 'Druk Booking Admin',
          passwordHash: await passwords.hash(password),
          role: 'SUPER_ADMIN',
          isVerified: true,
        },
        select: { id: true },
      });
      userId = created.id;
      log('Super admin account created');
    }
    await prisma.auditLog.create({ data: { actorId: null, action: 'user.seed_super_admin', targetType: 'user', targetId: userId } });
  }

  if (opts.sampleData) {
    if (opts.production) throw new Error('Refusing to create sample data in production');
    const hash = await passwords.hash(SAMPLE_PASSWORD);
    const now = new Date();
    for (const v of SAMPLE_VENUES) {
      const owner =
        (await prisma.user.findFirst({ where: { email: v.ownerEmail, deletedAt: null }, select: { id: true } })) ??
        (await prisma.user.create({
          data: { email: v.ownerEmail, fullName: `${v.name} Owner`, passwordHash: hash, role: 'VENUE_ADMIN', isVerified: true },
          select: { id: true },
        }));
      await prisma.venue.upsert({
        where: { adminUserId: owner.id },
        update: {},
        create: {
          adminUserId: owner.id,
          venueType: v.venueType,
          name: v.name,
          city: v.city,
          location: v.location,
          phone: '+97517000000',
          email: v.ownerEmail,
          status: 'APPROVED',
          submittedAt: now,
          approvedAt: now,
        },
      });
    }
    log(`Sample venues ready (${SAMPLE_VENUES.length}); owners sign in with password "${SAMPLE_PASSWORD}"`);
  }
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL && existsSync('../../.env')) process.loadEnvFile('../../.env');
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const opts: SeedOptions = {
    superAdminEmail: process.env.SEED_SUPER_ADMIN_EMAIL || undefined,
    superAdminPassword: process.env.SEED_SUPER_ADMIN_PASSWORD || undefined,
    superAdminName: process.env.SEED_SUPER_ADMIN_NAME || undefined,
    sampleData: process.env.SEED_SAMPLE_DATA === 'true',
    production: process.env.NODE_ENV === 'production',
  };
  if (!opts.superAdminEmail && !opts.sampleData) throw new Error('Nothing to do: set SEED_SUPER_ADMIN_EMAIL and/or SEED_SAMPLE_DATA=true');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    await runSeed(prisma, opts);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((e: unknown) => {
    process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
    process.exit(1);
  });
}
