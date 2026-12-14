import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  EnqueueReceiptBodyDto,
  IngestParsedReceiptBodyDto,
  ListReceiptsQueryDto,
  ListReceiptsResponseDto,
  ReceiptDetailDto,
  ReceiptMutationResponseDto,
} from '@sefaz/contracts';
import { extractQrMetadata } from '@sefaz/sefaz-parser';
import { PrismaService } from '../prisma/prisma.module';
import { SefazQueueProducer } from '../sefaz-queue/sefaz-queue.producer';
import { ReceiptCompletionService } from './receipt-completion.service';
import { toReceiptDetailDto, toReceiptSummaryDto } from './receipt-mapper';

@Injectable()
export class ReceiptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly completionService: ReceiptCompletionService,
    private readonly queueProducer: SefazQueueProducer,
  ) {}

  async ingestFastPathParsed(
    userId: string,
    dto: IngestParsedReceiptBodyDto,
  ): Promise<ReceiptMutationResponseDto> {
    let extractedKey: string | null = dto.parsed.accessKey ?? null;
    try {
      const meta = extractQrMetadata(dto.qrCodeUrl);
      extractedKey = extractedKey ?? meta.accessKey;
    } catch {
      // Mantem chave do payload
    }

    if (extractedKey) {
      const existing = await this.prisma.receipt.findUnique({
        where: {
          userId_accessKey: {
            userId,
            accessKey: extractedKey,
          },
        },
        include: { items: true, feedback: true },
      });

      if (existing && existing.status === 'COMPLETED') {
        return {
          receipt: toReceiptDetailDto(existing),
          deduplicated: true,
        };
      }

      if (existing) {
        const completed = await this.completionService.persistCompletedReceipt({
          userId,
          qrCodeUrl: dto.qrCodeUrl,
          parsed: dto.parsed,
          processedVia: 'FAST_PATH_3S',
          existingReceiptId: existing.id,
          fallbackAccessKey: extractedKey,
        });
        return { receipt: completed, deduplicated: false };
      }
    }

    const receipt = await this.completionService.persistCompletedReceipt({
      userId,
      qrCodeUrl: dto.qrCodeUrl,
      parsed: dto.parsed,
      processedVia: 'FAST_PATH_3S',
      fallbackAccessKey: extractedKey,
    });

    return {
      receipt,
      deduplicated: false,
    };
  }

  async enqueueForBackgroundFetch(
    userId: string,
    dto: EnqueueReceiptBodyDto,
  ): Promise<ReceiptMutationResponseDto> {
    let normalizedUrl = dto.qrCodeUrl.trim();
    let accessKey: string | null = null;
    let uf = 'RJ';

    try {
      const meta = extractQrMetadata(normalizedUrl);
      normalizedUrl = meta.normalizedUrl;
      accessKey = meta.accessKey;
      uf = meta.uf;
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'QR Code da SEFAZ invalido',
      );
    }

    if (accessKey) {
      const existing = await this.prisma.receipt.findUnique({
        where: {
          userId_accessKey: {
            userId,
            accessKey,
          },
        },
        include: { items: true, feedback: true },
      });

      if (existing) {
        if (existing.status === 'FAILED' || existing.status === 'MANUAL_REVIEW') {
          const reset = await this.prisma.receipt.update({
            where: { id: existing.id },
            data: {
              status: 'QUEUED',
              cooldownFlag: false,
              attempts: 0,
              nextRetryAt: null,
              lastError: dto.reason ?? null,
            },
            include: { items: true, feedback: true },
          });
          await this.queueProducer.enqueueImmediate(reset.id);
          return {
            receipt: toReceiptDetailDto(reset),
            deduplicated: true,
          };
        }

        return {
          receipt: toReceiptDetailDto(existing),
          deduplicated: true,
        };
      }
    }

    const created = await this.prisma.receipt.create({
      data: {
        userId,
        qrCodeUrl: normalizedUrl,
        accessKey,
        uf,
        status: 'QUEUED',
        cooldownFlag: false,
        attempts: 0,
        lastError:
          dto.reason ??
          'SEFAZ nao respondeu em 3s no celular; nota enviada para fila em segundo plano.',
        processedVia: 'PENDING',
      },
      include: { items: true, feedback: true },
    });

    await this.queueProducer.enqueueImmediate(created.id);

    return {
      receipt: toReceiptDetailDto(created),
      deduplicated: false,
    };
  }

  async listUserReceipts(
    userId: string,
    query: ListReceiptsQueryDto,
  ): Promise<ListReceiptsResponseDto> {
    const where: Prisma.ReceiptWhereInput = { userId };

    if (query.status) {
      where.status = query.status;
    }

    if (query.category) {
      where.items = {
        some: { category: query.category },
      };
    }

    if (query.month) {
      const [yearStr, monthStr] = query.month.split('-');
      const year = Number(yearStr);
      const monthIndex = Number(monthStr) - 1;
      const start = new Date(Date.UTC(year, monthIndex, 1));
      const end = new Date(Date.UTC(year, monthIndex + 1, 0, 23, 59, 59, 999));
      where.OR = [
        { issuedAt: { gte: start, lte: end } },
        { issuedAt: null, createdAt: { gte: start, lte: end } },
      ];
    }

    const [rows, activeQueueCount] = await Promise.all([
      this.prisma.receipt.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        take: query.limit ?? 50,
        include: {
          _count: { select: { items: true } },
          feedback: {
            select: { nutritionalScore: true, financialScore: true },
          },
        },
      }),
      this.prisma.receipt.count({
        where: {
          userId,
          status: { in: ['QUEUED', 'PROCESSING', 'COOLDOWN_RETRY'] },
        },
      }),
    ]);

    return {
      items: rows.map(toReceiptSummaryDto),
      activeQueueCount,
    };
  }

  async getReceiptById(userId: string, receiptId: string): Promise<ReceiptDetailDto> {
    const receipt = await this.prisma.receipt.findFirst({
      where: { id: receiptId, userId },
      include: {
        items: { orderBy: { totalPriceCents: 'desc' } },
        feedback: true,
      },
    });

    if (!receipt) {
      throw new NotFoundException('Nota fiscal nao encontrada');
    }

    return toReceiptDetailDto(receipt);
  }

  async retryReceipt(userId: string, receiptId: string): Promise<ReceiptDetailDto> {
    const receipt = await this.prisma.receipt.findFirst({
      where: { id: receiptId, userId },
    });

    if (!receipt) {
      throw new NotFoundException('Nota fiscal nao encontrada');
    }

    if (receipt.status === 'COMPLETED') {
      throw new BadRequestException('Esta nota fiscal ja foi processada com sucesso');
    }

    const updated = await this.prisma.receipt.update({
      where: { id: receipt.id },
      data: {
        status: 'QUEUED',
        cooldownFlag: false,
        attempts: 0,
        nextRetryAt: null,
        lastError: 'Reenvio manual solicitado pelo usuario',
      },
      include: { items: true, feedback: true },
    });

    await this.queueProducer.enqueueImmediate(updated.id);
    return toReceiptDetailDto(updated);
  }

  async deleteReceipt(userId: string, receiptId: string): Promise<void> {
    const receipt = await this.prisma.receipt.findFirst({
      where: { id: receiptId, userId },
      select: { id: true },
    });

    if (!receipt) {
      throw new NotFoundException('Nota fiscal nao encontrada');
    }

    await this.prisma.receipt.delete({ where: { id: receipt.id } });
  }
}
