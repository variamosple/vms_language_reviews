import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { UserSummary, UsersService } from './users.service';

export const SEARCH_MIN_LENGTH = 3;
export const SEARCH_MAX_RESULTS = 10;
export const LOOKUP_MAX = 50;

/**
 * A query parameter as a list of strings: absent gives an empty list, and
 * anything else than strings (`id[a]=b` gives an object) is refused.
 */
const stringList = (name: string, value: unknown): string[] => {
  if (value === undefined) {
    return [];
  }
  const values = Array.isArray(value) ? value : [value];
  if (!values.every((item) => typeof item === 'string')) {
    throw new BadRequestException({
      errorCode: 400,
      message: `${name} must be one or more strings.`,
    });
  }
  return values.map((item: string) => item.trim()).filter(Boolean);
};

/**
 * The accounts of the platform, read only: the admin service owns them.
 *
 * The routes that created, changed and deleted accounts are gone (LGB-02):
 * no caller used them. The list of every account is gone too: the
 * languages UI asks only for what it shows.
 */
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * - `?search=text`: at most 10 active accounts whose name holds the text
   *   (3 characters at least), identifier and name only, to pick a reviewer;
   * - `?id=...&email=...` (each repeatable, 50 at most in all): the accounts
   *   with these identifiers or addresses, to show the owner and the
   *   reviewers of a review. An address is given back only when it was
   *   asked.
   *
   * Without any of them: 400. A session that is not an active account of
   * the platform (a guest session): 403.
   */
  @Get()
  async find(
    @Req() request: Request,
    @Query('search') search?: unknown,
    @Query('id') id?: unknown,
    @Query('email') email?: unknown,
  ): Promise<UserSummary[]> {
    if (!(await this.usersService.isRegistered(request.user?.id))) {
      throw new ForbiddenException({
        errorCode: 403,
        message: 'Only an account of the platform can look up accounts.',
      });
    }

    if (search !== undefined) {
      const [text = ''] = stringList('search', search);
      if (text.length < SEARCH_MIN_LENGTH) {
        throw new BadRequestException({
          errorCode: 400,
          message: `search needs ${SEARCH_MIN_LENGTH} characters at least.`,
        });
      }
      return this.usersService.search(text, SEARCH_MAX_RESULTS);
    }

    const ids = stringList('id', id);
    const emails = stringList('email', email);
    if (ids.length === 0 && emails.length === 0) {
      throw new BadRequestException({
        errorCode: 400,
        message: 'Give search, or one id or email at least.',
      });
    }
    if (ids.length + emails.length > LOOKUP_MAX) {
      throw new BadRequestException({
        errorCode: 400,
        message: `At most ${LOOKUP_MAX} ids and emails.`,
      });
    }
    return this.usersService.lookup(ids, emails);
  }
}
