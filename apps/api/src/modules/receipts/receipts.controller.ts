import {
  BadRequestException,
  Controller,
  NotFoundException,
} from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import { apiContract } from '@sefaz/contracts';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { ReceiptsService } from './receipts.service';

@Controller()
export class ReceiptsController {
  constructor(private readonly receiptsService: ReceiptsService) {}

  @TsRestHandler(apiContract.receipts.ingestParsed)
  async ingestParsed(@CurrentUser() user: AuthenticatedUser) {
    return tsRestHandler(apiContract.receipts.ingestParsed, async ({ body }) => {
      try {
        const result = await this.receiptsService.ingestFastPathParsed(user.id, body);
        return {
          status: result.deduplicated ? 200 : 201,
          body: result,
        };
      } catch (err) {
        if (err instanceof BadRequestException) {
          return {
            status: 400,
            body: { statusCode: 400, error: 'Bad Request', message: err.message },
          };
        }
        throw err;
      }
    });
  }

  @TsRestHandler(apiContract.receipts.enqueue)
  async enqueue(@CurrentUser() user: AuthenticatedUser) {
    return tsRestHandler(apiContract.receipts.enqueue, async ({ body }) => {
      try {
        const result = await this.receiptsService.enqueueForBackgroundFetch(user.id, body);
        return {
          status: result.deduplicated ? 200 : 202,
          body: result,
        };
      } catch (err) {
        if (err instanceof BadRequestException) {
          return {
            status: 400,
            body: { statusCode: 400, error: 'Bad Request', message: err.message },
          };
        }
        throw err;
      }
    });
  }

  @TsRestHandler(apiContract.receipts.list)
  async list(@CurrentUser() user: AuthenticatedUser) {
    return tsRestHandler(apiContract.receipts.list, async ({ query }) => {
      const result = await this.receiptsService.listUserReceipts(user.id, query);
      return { status: 200, body: result };
    });
  }

  @TsRestHandler(apiContract.receipts.getById)
  async getById(@CurrentUser() user: AuthenticatedUser) {
    return tsRestHandler(apiContract.receipts.getById, async ({ params }) => {
      try {
        const receipt = await this.receiptsService.getReceiptById(user.id, params.id);
        return { status: 200, body: receipt };
      } catch (err) {
        if (err instanceof NotFoundException) {
          return {
            status: 404,
            body: { statusCode: 404, error: 'Not Found', message: err.message },
          };
        }
        throw err;
      }
    });
  }

  @TsRestHandler(apiContract.receipts.retry)
  async retry(@CurrentUser() user: AuthenticatedUser) {
    return tsRestHandler(apiContract.receipts.retry, async ({ params }) => {
      try {
        const receipt = await this.receiptsService.retryReceipt(user.id, params.id);
        return { status: 200, body: receipt };
      } catch (err) {
        if (err instanceof NotFoundException) {
          return {
            status: 404,
            body: { statusCode: 404, error: 'Not Found', message: err.message },
          };
        }
        if (err instanceof BadRequestException) {
          return {
            status: 400,
            body: { statusCode: 400, error: 'Bad Request', message: err.message },
          };
        }
        throw err;
      }
    });
  }

  @TsRestHandler(apiContract.receipts.remove)
  async remove(@CurrentUser() user: AuthenticatedUser) {
    return tsRestHandler(apiContract.receipts.remove, async ({ params }) => {
      try {
        await this.receiptsService.deleteReceipt(user.id, params.id);
        return { status: 200, body: { deleted: true } };
      } catch (err) {
        if (err instanceof NotFoundException) {
          return {
            status: 404,
            body: { statusCode: 404, error: 'Not Found', message: err.message },
          };
        }
        throw err;
      }
    });
  }
}
