import { NestFactory } from '@nestjs/core';
import * as cookieParser from 'cookie-parser';
import { initKeyStore } from '@variamosple/variamos-security';
import { AppModule } from './app.module';

async function bootstrap() {
  // The public key that verifies the session tokens
  // (VARIAMOS_PUBLIC_KEY_PATH): without it every request would be refused,
  // so the service does not start.
  await initKeyStore();

  const app = await NestFactory.create(AppModule);
  // The session cookie of the platform (authToken), read by SessionGuard
  app.use(cookieParser());
  app.enableCors();
  await app.listen(process.env.PORT || 3000);
}
bootstrap();
