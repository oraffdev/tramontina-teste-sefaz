import { InjectQueue } from '@nestjs/bullmq';
import { Controller, Module } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Queue } from 'bullmq';
import { apiContract } from '@sefaz/contracts';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.module';
import { SEFAZ_QUEUE_NAME } from '../sefaz-queue/sefaz-queue.constants';
import { SefazQueueModule } from '../sefaz-queue/sefaz-queue.module';

@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(SEFAZ_QUEUE_NAME)
    private readonly queue: Queue,
  ) {}

  @Public()
  @TsRestHandler(apiContract.health.check)
  async check() {
    return tsRestHandler(apiContract.health.check, async () => {
      let dbStatus = 'up';
      let redisStatus = 'up';

      try {
        await this.prisma.$queryRaw`SELECT 1`;
      } catch {
        dbStatus = 'down';
      }

      try {
        const client = (await this.queue.client) as unknown as { ping: () => Promise<string> };
        const pong = await client.ping();
        if (pong !== 'PONG') redisStatus = 'degraded';
      } catch {
        redisStatus = 'down';
      }

      const overall = dbStatus === 'up' && redisStatus === 'up' ? 'ok' : 'degraded';
      return {
        status: 200,
        body: {
          status: overall,
          timestamp: new Date().toISOString(),
          services: {
            database: dbStatus,
            redis: redisStatus,
          },
        },
      };
    });
  }
}

@Module({
  imports: [SefazQueueModule],
  controllers: [HealthController],
})
export class HealthModule {}
