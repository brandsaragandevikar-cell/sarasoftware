import service from './composer/service';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { buildCorsOptions } from './config/cors.config';
import { loadBackendEnv } from './config/load-env';

// The built entry's default export is the service node: the platform's
// artifact bootstrap calls its run(address, boot, inputDocument) to
// deserialize the environment, then boots the app.
export default service;

// The artifact bootstrap imports this file as CommonJS-with-default (the
// module.exports wrapper) and calls its run(address, boot, inputDocument);
// expose the service's process controller under that shape too.
export const run = service.run.bind(service);

// Start the app once the service's environment is stashed. The platform
// bootstraps the same node, whose boot thunk re-imports this module (already
// evaluated, no side effects left to run).
void service.run('sarasoftware.api', async () => {
  loadBackendEnv();

  // Secrets arrive through the service's input, never from the environment.
  const input = service.input();
  process.env.JWT_SECRET = input.jwtSecret.expose();
  process.env.JWT_REFRESH_SECRET = input.jwtRefreshSecret.expose();

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  // Serve public folder for image uploads with aggressive disk caching
  app.useStaticAssets(join(__dirname, '..', 'public'), {
    maxAge: 2592000000, // 30 days
    etag: true,
    lastModified: true,
    setHeaders: (res: import('express').Response, filePath: string) => {
      if (filePath.match(/\.(jpg|jpeg|png|webp|gif|svg)$/i)) {
        res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
      }
    },
  });

  // Global filters, interceptors, validation pipes
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.enableCors(buildCorsOptions());

  // Setup Swagger API Documentation
  const config = new DocumentBuilder()
    .setTitle('SARA Gandevikar Jewellers Backend API')
    .setDescription(
      'Enterprise API for SARA Gandevikar Jewellers: Product Catalogue, Live Bullion Pricing Engine, Dynamic Price Calculation, and Multichannel Store Branches.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(service.port(), '0.0.0.0');
  console.log(`Backend server running on port ${service.port()}`);
  console.log(`Swagger documentation available at http://localhost:${service.port()}/api/docs`);
});
