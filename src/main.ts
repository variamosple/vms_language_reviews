import { NestFactory } from '@nestjs/core';
import { initKeyStore } from '@variamosple/variamos-security';
import { AppModule } from './app.module';
import { configureApplication } from './configure-application';

async function bootstrap() {
  // The public key that verifies the session tokens
  // (VARIAMOS_PUBLIC_KEY_PATH): without it every request would be refused,
  // so the service does not start.
  await initKeyStore();

  const app = await NestFactory.create(AppModule);
  configureApplication(app);
  await app.listen(process.env.PORT || 3000);
}
bootstrap();
