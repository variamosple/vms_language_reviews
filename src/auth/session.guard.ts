import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  firstValid,
  getTokens,
  sessionInfoToSessionUser,
  validateSession,
} from '@variamosple/variamos-security';
import type { Request } from 'express';
import { IS_PUBLIC } from './public.decorator';

/**
 * Global guard of the service: every route needs the session token the
 * admin service signs (RS256), read and checked by variamos-security as in
 * the other services: the `authToken` cookie that the admin service sets
 * (SameSite=Strict, so not sent by a request from another site), then the
 * `Authorization: Bearer` header. Routes marked `@Public()` are let
 * through.
 *
 * Without a valid session the answer is 401 with `{ errorCode, message }`,
 * the error contract of variamos-security. The session user is put on
 * `request.user`.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const answer = await firstValid(getTokens(request), validateSession);
    if (answer.errorCode || !answer.data) {
      throw new UnauthorizedException({
        errorCode: 401,
        message: answer.message ?? 'Please log in.',
      });
    }

    request.user = sessionInfoToSessionUser(answer.data);
    return true;
  }
}
