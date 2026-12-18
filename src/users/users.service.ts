import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { User } from './entities/user.entity';

/** What the languages UI may know of an account. */
export interface UserSummary {
  id: string;
  name: string;
  /** Only when the caller asked for the account by this address. */
  email?: string;
}

/** `%`, `_` and `\` match themselves in an ILIKE pattern. */
const escapeLike = (text: string): string => text.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
  ) {}

  /**
   * Whether `id` is an active account of the platform. A guest session has
   * an identifier of its own, in no row of the table.
   */
  async isRegistered(id: string | undefined): Promise<boolean> {
    if (!id) {
      return false;
    }
    const count = await this.usersRepository.count({
      where: { id, isEnabled: true, isDeleted: false },
    });
    return count > 0;
  }

  /**
   * At most `limit` active accounts whose name holds `text`, whatever the
   * case, by name: the identifier and the name only.
   */
  async search(text: string, limit: number): Promise<UserSummary[]> {
    const users = await this.usersRepository
      .createQueryBuilder('u')
      .select(['u.id', 'u.name'])
      .where('u.name ILIKE :pattern', { pattern: `%${escapeLike(text)}%` })
      .andWhere('u.isEnabled = true')
      .andWhere('u.isDeleted = false')
      .orderBy('u.name', 'ASC')
      .limit(limit)
      .getMany();
    return users.map(({ id, name }) => ({ id, name }));
  }

  /**
   * The accounts with one of `ids` or one of `emails` (whatever the case).
   * The address of an account is given back only when it was asked, as it
   * was asked, so that the caller can match it.
   */
  async lookup(ids: string[], emails: string[]): Promise<UserSummary[]> {
    if (ids.length === 0 && emails.length === 0) {
      return [];
    }

    const askedEmails = new Map(
      emails.map((email) => [email.toLowerCase(), email]),
    );
    const users = await this.usersRepository
      .createQueryBuilder('u')
      .select(['u.id', 'u.name', 'u.email'])
      .where(
        new Brackets((query) => {
          if (ids.length > 0) {
            query.orWhere('u.id IN (:...ids)', { ids });
          }
          if (askedEmails.size > 0) {
            query.orWhere('LOWER(u.email) IN (:...emails)', {
              emails: [...askedEmails.keys()],
            });
          }
        }),
      )
      .getMany();

    return users.map(({ id, name, email }) => {
      const asked = askedEmails.get(email.toLowerCase());
      return asked ? { id, name, email: asked } : { id, name };
    });
  }
}
