import './config/load-env';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { buildCorsOptions } from './config/cors.config';
import { ImageStorageService } from './storage/image-storage.service';
import { serveStoredUploads } from './storage/uploads.middleware';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  // A full table of 100 products with their price rows is larger than the 100 KB default
  app.useBodyParser('json', { limit: '2mb' });

  // Serve public folder for image uploads with aggressive disk caching
  app.useStaticAssets(join(__dirname, '..', 'public'), {
    maxAge: 2592000000, // 30 days
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
      if (filePath.match(/\.(jpg|jpeg|png|webp|gif|svg)$/i)) {
        res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
      }
    },
  });

  // Uploaded images that are not on this server's disk (after a redeploy) come from image storage
  app.use('/uploads', serveStoredUploads(app.get(ImageStorageService, { strict: false })));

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

  const port = Number(process.env.PORT) || 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`Backend server running on http://localhost:${port}`);
  console.log(`Swagger documentation available at http://localhost:${port}/api/docs`);
}
void bootstrap();
