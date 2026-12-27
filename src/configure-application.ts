import { INestApplication } from '@nestjs/common';
import * as cookieParser from 'cookie-parser';

/** Everything main.ts sets on the application before it listens. */
export function configureApplication(app: INestApplication): void {
  // The session cookie of the platform (authToken), read by SessionGuard
  app.use(cookieParser());
  app.enableCors();
  // docker stop sends SIGTERM to node, process 1 of the container, which
  // ignores a signal nobody listens to: Docker killed the service after 10 s.
  // Nest now closes the HTTP server, then TypeORM its connections, and node
  // exits by itself.
  app.enableShutdownHooks(['SIGTERM', 'SIGINT']);
}
