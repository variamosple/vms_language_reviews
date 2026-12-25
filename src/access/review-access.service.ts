import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Reviewer } from '../reviewers/entities/reviewer.entity';
import { User } from '../users/entities/user.entity';
import { Language } from './entities/language.entity';
import { UserLanguage } from './entities/user-language.entity';
import { forbidden, notFound } from './http-errors';
import {
  Actor,
  decide,
  LanguageLink,
  ReviewAction,
  seesAllReviews,
} from './review-rules';

@Injectable()
export class ReviewAccessService {
  constructor(
    @InjectRepository(Language)
    private languages: Repository<Language>,
    @InjectRepository(Reviewer)
    private reviewers: Repository<Reviewer>,
  ) {}

  /**
   * Refuses (403, or 404 with `hiddenMessage`) unless the session may do
   * `action` on the review of the language.
   */
  async require(
    actor: Actor | null | undefined,
    languageId: number,
    action: ReviewAction,
    hiddenMessage = 'Language not found.',
  ): Promise<void> {
    const link = await this.link(actor?.id ?? '', languageId);
    const decision = decide(actor, link, action);
    if (decision === 'hidden') {
      throw notFound(hiddenMessage);
    }
    if (decision === 'forbidden') {
      throw forbidden('You cannot do this on the review of this language.');
    }
  }

  /** The lists of every language are for the director. */
  requireAll(actor: Actor | null | undefined): void {
    if (!seesAllReviews(actor)) {
      throw forbidden('You cannot list the reviews of every language.');
    }
  }

  /** What links an account to a language. */
  async link(userId: string, languageId: number): Promise<LanguageLink> {
    const row = await this.languages
      .createQueryBuilder('l')
      .leftJoin(
        UserLanguage,
        'ul',
        'ul.languageId = l.id AND ul.userId = :userId',
        { userId },
      )
      .select('l.stateAccept', 'state')
      .addSelect('ul.accessLevel', 'accessLevel')
      .where('l.id = :languageId', { languageId: String(languageId) })
      .getRawOne<{ state: string | null; accessLevel: string | null }>();
    if (!row) {
      return {};
    }
    return {
      ...row,
      isReviewer:
        !row.accessLevel && (await this.isReviewer(userId, languageId)),
    };
  }

  /**
   * A reviewer is known by an address: it must be the present address of the
   * active account of the session, read in the database and not in the token.
   */
  private async isReviewer(
    userId: string,
    languageId: number,
  ): Promise<boolean> {
    const count = await this.reviewers
      .createQueryBuilder('r')
      .innerJoin('r.languageReview', 'review')
      .innerJoin(User, 'u', 'LOWER(u.email) = LOWER(r.email)')
      .where('review.languageId = :languageId', { languageId })
      .andWhere('u.id = :userId', { userId })
      .andWhere('u.isEnabled = true')
      .andWhere('u.isDeleted = false')
      .getCount();
    return count > 0;
  }
}
