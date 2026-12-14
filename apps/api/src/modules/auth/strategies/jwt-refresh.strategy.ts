import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.module';
import { sha256Hash } from '../../../common/crypto/password.util';
import {
  JwtRefreshPayload,
  REFRESH_TOKEN_COOKIE,
  extractCookieFromRequest,
} from '../auth.constants';

export interface ValidatedRefreshSession {
  userId: string;
  sessionId: string;
}

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: (req: Request) => extractCookieFromRequest(req, REFRESH_TOKEN_COOKIE),
      ignoreExpiration: false,
      passReqToCallback: true,
      secretOrKey:
        configService.get<string>('JWT_REFRESH_SECRET') ??
        'dev-sefaz-nutri-fin-jwt-refresh-secret-2026-secure-key',
    });
  }

  async validate(req: Request, payload: JwtRefreshPayload): Promise<ValidatedRefreshSession> {
    const rawRefreshToken = extractCookieFromRequest(req, REFRESH_TOKEN_COOKIE);
    if (!rawRefreshToken || !payload?.sub || !payload?.jti || payload.type !== 'refresh') {
      throw new UnauthorizedException('Refresh token ausente ou invalido');
    }

    const storedSession = await this.prisma.refreshToken.findUnique({
      where: { id: payload.jti },
    });

    if (
      !storedSession ||
      storedSession.userId !== payload.sub ||
      storedSession.revokedAt !== null ||
      storedSession.expiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException('Sessao expirada ou revogada');
    }

    const incomingHash = sha256Hash(rawRefreshToken);
    if (storedSession.tokenHash !== incomingHash) {
      // Possivel tentativa de reuso de refresh token: revoga todas as sessoes do usuario
      await this.prisma.refreshToken.updateMany({
        where: { userId: payload.sub, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token invalido');
    }

    return {
      userId: payload.sub,
      sessionId: storedSession.id,
    };
  }
}
