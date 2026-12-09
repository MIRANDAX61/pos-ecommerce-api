
import 'dotenv/config';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client.js';
import { UserRole } from '../src/generated/prisma/enums.js';

function getRequiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }

  return value;
}

const connectionString = getRequiredEnv('APP_DATABASE_URL');

const caCertificate = readFileSync(
  join(process.cwd(), 'certs', 'supabase-ca.crt'),
  'utf8',
);

const adapter = new PrismaPg({
  connectionString,
  ssl: {
    ca: caCertificate,
    rejectUnauthorized: true,
  },
});

const prisma = new PrismaClient({ adapter });

async function main() {
  const users = [
    {
      fullName: getRequiredEnv('SEED_ADMIN_NAME'),
      email: getRequiredEnv('SEED_ADMIN_EMAIL'),
      password: getRequiredEnv('SEED_ADMIN_PASSWORD'),
      role: UserRole.ADMIN,
    },
    {
      fullName: getRequiredEnv('SEED_CASHIER_NAME'),
      email: getRequiredEnv('SEED_CASHIER_EMAIL'),
      password: getRequiredEnv('SEED_CASHIER_PASSWORD'),
      role: UserRole.CASHIER,
    },
    {
      fullName: getRequiredEnv('SEED_CUSTOMER_NAME'),
      email: getRequiredEnv('SEED_CUSTOMER_EMAIL'),
      password: getRequiredEnv('SEED_CUSTOMER_PASSWORD'),
      role: UserRole.CUSTOMER,
    },
  ];

  for (const user of users) {
    const passwordHash = await bcrypt.hash(user.password, 12);

    const savedUser = await prisma.user.upsert({
      where: {
        email: user.email,
      },
      update: {
        fullName: user.fullName,
        passwordHash,
        role: user.role,
        isActive: true,
      },
      create: {
        fullName: user.fullName,
        email: user.email,
        passwordHash,
        role: user.role,
        isActive: true,
      },
    });

    console.log(
      `✓ ${user.role} preparado. ID: ${savedUser.id}`,
    );
  }

  console.log('Seed ejecutado correctamente.');
}

main()
  .catch((error: unknown) => {
    console.error('Error ejecutando seed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
