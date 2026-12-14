import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { buildOpenApiDocument } from './open-api';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  app.use(cookieParser());

  const corsOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:3100')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (origin, callback) => {
      if (
        !origin ||
        corsOrigins.includes(origin) ||
        origin.endsWith('.trycloudflare.com') ||
        origin.endsWith('.vercel.app')
      ) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  });

  const openApiDoc = buildOpenApiDocument() as unknown as OpenAPIObject;
  SwaggerModule.setup('docs', app, openApiDoc, {
    customSiteTitle: 'SEFAZ NutriFin — Swagger OpenAPI',
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3101);
  await app.listen(port, '0.0.0.0');
  logger.log(`API NestJS rodando em http://0.0.0.0:${port}`);
  logger.log(`Swagger OpenAPI disponivel em http://localhost:${port}/docs`);
}

bootstrap();
