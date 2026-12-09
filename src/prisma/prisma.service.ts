
import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PrismaClient } from '../generated/prisma/client.js';
import type { EnvVars } from '../config/env.validation.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(configService: ConfigService<EnvVars, true>) {
    const databaseUrl = configService.getOrThrow('APP_DATABASE_URL', {
      infer: true,
    });

    const caCertificate = readFileSync(
      join(process.cwd(), 'certs', 'supabase-ca.crt'),
      'utf8',
    );

    const adapter = new PrismaPg({
      connectionString: databaseUrl,
      ssl: {
        ca: caCertificate,
        rejectUnauthorized: true,
      },
    });

    super({ adapter });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
