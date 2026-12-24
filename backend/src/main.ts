import dotenv from 'dotenv';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import helmet from 'helmet';
import compression from 'compression';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { LoggerService } from '@/logger/logger.service';
import { ConfigService } from '@nestjs/config';
import { SentryService } from '@/sentry/sentry.service';

// Load .env as early as possible so Sentry (initialised below) can read
// SENTRY_DSN and friends before Nest's ConfigModule bootstraps.
dotenv.config();

// Sentry must be initialised before NestFactory.create so that crashes during
// bootstrap itself are captured, and before the process handlers below so its
// own uncaughtException/unhandledRejection listeners are registered first.
// ConfigService/LoggerService are instantiated directly here (rather than
// injected) because the DI container does not exist yet.
const sentryService = new SentryService(
  new ConfigService(),
  new LoggerService(),
);
sentryService.init();

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
    bufferLogs: true,
  });

  const logger = app.get(LoggerService);
  app.useLogger(logger);

  const configService = app.get(ConfigService);
  const isProd = configService.get<string>('NODE_ENV') === 'production';

  app.use(
    helmet({
      contentSecurityPolicy: isProd ? undefined : false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  app.use(compression());

  const allowedOrigins = (configService.get<string>('CORS_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    // Do not reflect arbitrary origins when credentials are enabled. Native
    // clients do not require CORS; web deployments must explicitly opt in.
    origin: allowedOrigins.length > 0 ? allowedOrigins : false,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  });

  app.set('trust proxy', 1);

  app.useGlobalFilters(new AllExceptionsFilter(logger));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  if (!isProd) {
    const config = new DocumentBuilder()
      .setTitle('School Management System API')
      .setDescription('API for admin, teacher and student module')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  app.enableShutdownHooks();

  // Joi already defaults PORT to 5000 and refuses to boot without it, so the
  // old `?? 3000` fallback was unreachable and only misleading.
  const port = configService.get<number>('PORT') ?? 5000;
  await app.listen(port, '0.0.0.0');
  logger.log(`Server listening on port ${port}`, 'Bootstrap');
}

process.on('unhandledRejection', (reason) => {
  // Sentry's onUnhandledRejectionIntegration listener is registered first by
  // sentryService.init(); it captures the rejection. This handler only logs.
  console.error('Unhandled Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  // Sentry's listener (registered during init above) runs before this one and
  // captures the error without exiting because another handler exists. Flush
  // the queue before exiting so the event isn't lost in the transport buffer.
  void (async () => {
    try {
      await sentryService.flush(2000);
    } finally {
      process.exit(1);
    }
  })();
});

bootstrap().catch(async (err) => {
  console.error('Bootstrap failed:', err);
  sentryService.captureException(err);
  try {
    await sentryService.flush(2000);
  } finally {
    process.exit(1);
  }
});
