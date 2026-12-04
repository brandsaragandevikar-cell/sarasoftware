import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import service from '../composer/service';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    // On Compute the connection arrives from the service declaration's
    // `postgres(...)` dependency; nothing reads DATABASE_URL.
    const { db } = service.load();
    super({ datasources: { db: { url: db.url } } });
  }

  async onModuleInit() {
    try {
      await this.$connect();
    } catch (error) {
      this.logger.warn(
        `Database connection deferred (ensure PostgreSQL is running on localhost:5432): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
