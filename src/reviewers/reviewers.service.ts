import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { badRequest, conflict, notFound } from '../access/http-errors';
import { LanguageReview } from '../languagereviews/entities/languagereview.entity';
import { User } from '../users/entities/user.entity';
import { Reviewer } from './entities/reviewer.entity';

@Injectable()
export class ReviewersService {
  constructor(
    @InjectRepository(Reviewer)
    private reviewerRepository: Repository<Reviewer>,
  ) {}

  /** Adds the accounts with these addresses to a review, all or none. */
  add(reviewId: number, emails: string[]) {
    return this.reviewerRepository.manager.transaction(async (manager) => {
      const accounts = await this.newReviewers(manager, reviewId, emails);
      return manager.insert(
        Reviewer,
        accounts.map((email) => ({ email, languageReview: { id: reviewId } })),
      );
    });
  }

  findAll() {
    return this.reviewerRepository.find();
  }

  /** With its review, which gives the language. */
  findOne(id: number) {
    return this.reviewerRepository.findOne({
      where: { id },
      relations: ['languageReview'],
    });
  }

  update(id: number, reviewId: number, email: string) {
    return this.reviewerRepository.manager.transaction(async (manager) => {
      const [address] = await this.newReviewers(manager, reviewId, [email], id);
      return manager.update(Reviewer, { id }, { email: address });
    });
  }

  remove(id: number) {
    return this.reviewerRepository.delete(id);
  }

  /**
   * The addresses as the accounts have them. 400: no active account has one
   * of them; 409: one of them is already a reviewer (`exceptId` aside).
   */
  private async newReviewers(
    manager: EntityManager,
    reviewId: number,
    emails: string[],
    exceptId?: number,
  ): Promise<string[]> {
    // The lock makes two requests at once wait for each other
    const review = await manager.findOne(LanguageReview, {
      where: { id: reviewId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!review) {
      throw notFound('Review not found.');
    }

    const asked = emails.map((email) => email.toLowerCase());
    const accounts = await manager
      .createQueryBuilder(User, 'u')
      .where('LOWER(u.email) IN (:...asked)', { asked })
      .andWhere('u.isEnabled = true')
      .andWhere('u.isDeleted = false')
      .getMany();
    const known = new Map(
      accounts.map(({ email }) => [email.toLowerCase(), email]),
    );
    if (!asked.every((email) => known.has(email))) {
      throw badRequest('A reviewer must be an active account.');
    }

    const present = await manager.findBy(Reviewer, {
      languageReview: { id: reviewId },
    });
    const taken = present
      .filter(({ id }) => id !== exceptId)
      .map(({ email }) => email.toLowerCase());
    if (
      new Set(asked).size < asked.length ||
      asked.some((email) => taken.includes(email))
    ) {
      throw conflict('This account is already a reviewer.');
    }
    return asked.map((email) => known.get(email));
  }
}
