import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/**
 * Lets a route through without a session. The service guard
 * (`SessionGuard`) refuses every other route without a valid session token:
 * only the health check of the platform is public.
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);
