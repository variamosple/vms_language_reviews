import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { SessionUser } from '@variamosple/variamos-security';
import { Repository } from 'typeorm';
import { Language } from '../access/entities/language.entity';
import { UserLanguage } from '../access/entities/user-language.entity';
import { conflict, notFound } from '../access/http-errors';
import { Comment } from '../comments/entities/comment.entity';
import { Reviewer } from '../reviewers/entities/reviewer.entity';
import { User } from '../users/entities/user.entity';
import { LanguageReview } from './entities/languagereview.entity';

@Injectable()
export class LanguagereviewsService {
  constructor(
    @InjectRepository(LanguageReview)
    private languageReviewRepository: Repository<LanguageReview>,
  ) {}

  /**
   * Starts the review of a language: one at a time, for the owner of the
   * language, or for `author` when the language has no owner.
   */
  create(
    languageId: number,
    author: Pick<SessionUser, 'id' | 'email'>,
  ): Promise<LanguageReview> {
    return this.languageReviewRepository.manager.transaction(
      async (manager) => {
        // The lock makes two requests at once wait for each other, until the
        // end of the transaction. An advisory lock: the language belongs to
        // another service, and locking its row needs the right to change it.
        await manager.query(
          "SELECT pg_advisory_xact_lock(hashtext('language_review'), $1)",
          [languageId],
        );
        const language = await manager.findOneBy(Language, {
          id: String(languageId),
        });
        if (!language || language.stateAccept === 'DELETED') {
          throw notFound('Language not found.');
        }
        if (await manager.countBy(LanguageReview, { languageId })) {
          throw conflict('This language already has a review.');
        }

        const link = await manager.findOneBy(UserLanguage, {
          languageId: String(languageId),
          accessLevel: 'OWNER',
        });
        const owner =
          (link && (await manager.findOneBy(User, { id: link.userId }))) ||
          author;
        return manager.save(LanguageReview, {
          languageId,
          status: 'review',
          languageOwner: owner.id,
          languageOwnerEmail: owner.email,
        });
      },
    );
  }

  findAll() {
    return this.languageReviewRepository.find({
      relations: ['reviewers', 'comments'],
    });
  }

  findOne(id: number) {
    return this.languageReviewRepository.findOneBy({ id });
  }

  findByLanguageId(languageId: number) {
    return this.languageReviewRepository.findOne({
      where: { languageId },
      relations: ['reviewers', 'comments'],
    });
  }

  updateStatus(id: number, status: string) {
    return this.languageReviewRepository.update({ id }, { status });
  }

  /** A review with reviewers or comments is kept: they are deleted first. */
  remove(id: number) {
    return this.languageReviewRepository.manager.transaction(
      async (manager) => {
        // Nobody adds a reviewer or a comment while the review is locked
        await manager.findOne(LanguageReview, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });
        const languageReview = { id };
        if (
          (await manager.countBy(Reviewer, { languageReview })) ||
          (await manager.countBy(Comment, { languageReview }))
        ) {
          throw conflict('This review still has reviewers or comments.');
        }
        return manager.delete(LanguageReview, { id });
      },
    );
  }
}
