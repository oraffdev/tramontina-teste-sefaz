import {
  ConflictException,
  Controller,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Request, Response } from 'express';
import { apiContract } from '@sefaz/contracts';
import { Public } from '../../common/decorators/public.decorator';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { AuthService } from './auth.service';
import { JwtRefreshGuard } from './guards/jwt-refresh.guard';
import type { ValidatedRefreshSession } from './strategies/jwt-refresh.strategy';
import { REFRESH_TOKEN_COOKIE, extractCookieFromRequest } from './auth.constants';

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @TsRestHandler(apiContract.auth.register)
  async register(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return tsRestHandler(apiContract.auth.register, async ({ body }) => {
      try {
        const result = await this.authService.register(body, req.headers['user-agent']);
        this.authService.attachAuthCookies(res, result.accessToken, result.refreshToken);
        return { status: 201, body: result.sessionResponse };
      } catch (err) {
        if (err instanceof ConflictException) {
          return {
            status: 409,
            body: { statusCode: 409, error: 'Conflict', message: err.message },
          };
        }
        throw err;
      }
    });
  }

  @Public()
  @TsRestHandler(apiContract.auth.login)
  async login(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return tsRestHandler(apiContract.auth.login, async ({ body }) => {
      try {
        const result = await this.authService.login(body, req.headers['user-agent']);
        this.authService.attachAuthCookies(res, result.accessToken, result.refreshToken);
        return { status: 200, body: result.sessionResponse };
      } catch (err) {
        if (err instanceof UnauthorizedException) {
          return {
            status: 401,
            body: { statusCode: 401, error: 'Unauthorized', message: err.message },
          };
        }
        throw err;
      }
    });
  }

  @Public()
  @UseGuards(JwtRefreshGuard)
  @TsRestHandler(apiContract.auth.refresh)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return tsRestHandler(apiContract.auth.refresh, async () => {
      const refreshSession = req.user as ValidatedRefreshSession;
      const result = await this.authService.rotateRefreshSession(
        refreshSession.userId,
        refreshSession.sessionId,
        req.headers['user-agent'],
      );
      this.authService.attachAuthCookies(res, result.accessToken, result.refreshToken);
      return { status: 200, body: result.sessionResponse };
    });
  }

  @TsRestHandler(apiContract.auth.logout)
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return tsRestHandler(apiContract.auth.logout, async () => {
      const rawRefresh = extractCookieFromRequest(req, REFRESH_TOKEN_COOKIE);
      await this.authService.logout(user.id, rawRefresh);
      this.authService.clearAuthCookies(res);
      return { status: 200, body: { success: true } };
    });
  }

  @TsRestHandler(apiContract.auth.me)
  async me(@CurrentUser() user: AuthenticatedUser) {
    return tsRestHandler(apiContract.auth.me, async () => {
      const profile = await this.authService.getMe(user.id);
      return { status: 200, body: profile };
    });
  }

  @TsRestHandler(apiContract.auth.updateProfile)
  async updateProfile(@CurrentUser() user: AuthenticatedUser) {
    return tsRestHandler(apiContract.auth.updateProfile, async ({ body }) => {
      const updated = await this.authService.updateProfile(user.id, body);
      return { status: 200, body: updated };
    });
  }
}
