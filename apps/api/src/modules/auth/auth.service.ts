import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Response } from 'express';
import type { User } from '@prisma/client';
import type {
  AuthSessionResponseDto,
  LoginBodyDto,
  RegisterBodyDto,
  UpdateProfileBodyDto,
  UserDto,
} from '@sefaz/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { hashPassword, sha256Hash, verifyPassword } from '../../common/crypto/password.util';
import {
  ACCESS_TOKEN_COOKIE,
  JwtAccessPayload,
  JwtRefreshPayload,
  REFRESH_TOKEN_COOKIE,
} from './auth.constants';

export interface IssuedTokensResult {
  sessionResponse: AuthSessionResponseDto;
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlSeconds: number;
  private readonly cookieSecure: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    configService: ConfigService,
  ) {
    this.accessSecret =
      configService.get<string>('JWT_ACCESS_SECRET') ??
      'dev-sefaz-nutri-fin-jwt-access-secret-2026-secure-key';
    this.refreshSecret =
      configService.get<string>('JWT_REFRESH_SECRET') ??
      'dev-sefaz-nutri-fin-jwt-refresh-secret-2026-secure-key';
    this.accessTtlSeconds = Number(configService.get<string>('JWT_ACCESS_TTL_SECONDS') ?? 900);
    this.refreshTtlSeconds = Number(
      configService.get<string>('JWT_REFRESH_TTL_SECONDS') ?? 60 * 60 * 24 * 30,
    );
    this.cookieSecure = configService.get<string>('COOKIE_SECURE') === 'true';
  }

  async register(dto: RegisterBodyDto, userAgent?: string): Promise<IssuedTokensResult> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existing) {
      throw new ConflictException('Ja existe uma conta cadastrada com este e-mail');
    }

    const passwordHash = await hashPassword(dto.password);
    const user = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        name: dto.name.trim(),
        passwordHash,
        monthlyBudgetCents: dto.monthlyBudgetCents ?? 150000,
        nutritionalGoal: dto.nutritionalGoal ?? 'BALANCED',
      },
    });

    return this.issueSessionTokens(user, userAgent);
  }

  async login(dto: LoginBodyDto, userAgent?: string): Promise<IssuedTokensResult> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      throw new UnauthorizedException('E-mail ou senha incorretos');
    }

    const valid = await verifyPassword(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('E-mail ou senha incorretos');
    }

    return this.issueSessionTokens(user, userAgent);
  }

  async rotateRefreshSession(
    userId: string,
    oldSessionId: string,
    userAgent?: string,
  ): Promise<IssuedTokensResult> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Usuario nao encontrado');
    }

    await this.prisma.refreshToken.update({
      where: { id: oldSessionId },
      data: { revokedAt: new Date() },
    });

    return this.issueSessionTokens(user, userAgent);
  }

  async logout(userId: string, rawRefreshToken: string | null): Promise<void> {
    if (rawRefreshToken) {
      const hash = sha256Hash(rawRefreshToken);
      await this.prisma.refreshToken.updateMany({
        where: { userId, tokenHash: hash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  }

  async getMe(userId: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Usuario nao encontrado');
    }
    return this.toUserDto(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileBodyDto): Promise<UserDto> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.monthlyBudgetCents !== undefined
          ? { monthlyBudgetCents: dto.monthlyBudgetCents }
          : {}),
        ...(dto.nutritionalGoal !== undefined ? { nutritionalGoal: dto.nutritionalGoal } : {}),
      },
    });
    return this.toUserDto(user);
  }

  attachAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
    const baseOptions: CookieOptions = {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.cookieSecure,
      path: '/',
    };

    res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
      ...baseOptions,
      maxAge: this.accessTtlSeconds * 1000,
    });

    res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
      ...baseOptions,
      maxAge: this.refreshTtlSeconds * 1000,
    });
  }

  clearAuthCookies(res: Response): void {
    const baseOptions: CookieOptions = {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.cookieSecure,
      path: '/',
    };

    res.clearCookie(ACCESS_TOKEN_COOKIE, baseOptions);
    res.clearCookie(REFRESH_TOKEN_COOKIE, baseOptions);
  }

  private async issueSessionTokens(user: User, userAgent?: string): Promise<IssuedTokensResult> {
    const accessExpiresAt = new Date(Date.now() + this.accessTtlSeconds * 1000);
    const refreshExpiresAt = new Date(Date.now() + this.refreshTtlSeconds * 1000);

    const sessionRecord = await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: 'pending',
        userAgent: userAgent?.slice(0, 255) ?? null,
        expiresAt: refreshExpiresAt,
      },
    });

    const accessPayload: JwtAccessPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      type: 'access',
    };

    const refreshPayload: JwtRefreshPayload = {
      sub: user.id,
      jti: sessionRecord.id,
      type: 'refresh',
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.accessSecret,
        expiresIn: this.accessTtlSeconds,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.refreshSecret,
        expiresIn: this.refreshTtlSeconds,
      }),
    ]);

    await this.prisma.refreshToken.update({
      where: { id: sessionRecord.id },
      data: { tokenHash: sha256Hash(refreshToken) },
    });

    return {
      accessToken,
      refreshToken,
      sessionResponse: {
        user: this.toUserDto(user),
        accessExpiresAt: accessExpiresAt.toISOString(),
      },
    };
  }

  private toUserDto(user: User): UserDto {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      monthlyBudgetCents: user.monthlyBudgetCents,
      nutritionalGoal: user.nutritionalGoal,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
