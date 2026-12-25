import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { badRequest, notFound, positiveId } from '../access/http-errors';
import { ReviewAccessService } from '../access/review-access.service';
import type { ReviewAction } from '../access/review-rules';
import { LanguagereviewsService } from '../languagereviews/languagereviews.service';
import { ReviewersService } from './reviewers.service';
import { Reviewer } from './entities/reviewer.entity';

const NOT_FOUND = 'Reviewer not found.';
const REVIEW_NOT_FOUND = 'Review not found.';
export const BULK_MAX = 50;

interface ReviewerBody {
  email?: unknown;
  languageReview?: unknown;
}

const emailOf = (body: ReviewerBody): string => {
  const email = body?.email;
  if (typeof email !== 'string' || !email.trim()) {
    throw badRequest('email must be a text.');
  }
  return email.trim();
};

/** Who does what: `access/review-rules.ts`. */
@Controller('reviewers')
export class ReviewersController {
  constructor(
    private readonly reviewersService: ReviewersService,
    private readonly reviews: LanguagereviewsService,
    private readonly access: ReviewAccessService,
  ) {}

  @Post()
  create(@Req() request: Request, @Body() body: ReviewerBody) {
    return this.add(request, [body]);
  }

  /** All of them or none, for one review. */
  @Post('/bulk')
  createMany(@Req() request: Request, @Body() body: ReviewerBody[]) {
    if (!Array.isArray(body) || !body.length || body.length > BULK_MAX) {
      throw badRequest(`Give a list of 1 to ${BULK_MAX} reviewers.`);
    }
    return this.add(request, body);
  }

  @Get()
  findAll(@Req() request: Request) {
    this.access.requireAll(request.user);
    return this.reviewersService.findAll();
  }

  @Get(':id')
  async findOne(@Req() request: Request, @Param('id') id: string) {
    const { id: reviewerId, email } = await this.reviewerFor(
      request,
      id,
      'read',
    );
    return { id: reviewerId, email };
  }

  /** The address only: a reviewer stays on the same review. */
  @Patch(':id')
  async update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: ReviewerBody,
  ) {
    const reviewer = await this.reviewerFor(request, id, 'manage');
    return this.reviewersService.update(
      reviewer.id,
      reviewer.languageReview.id,
      emailOf(body),
    );
  }

  @Delete(':id')
  async remove(@Req() request: Request, @Param('id') id: string) {
    const reviewer = await this.reviewerFor(request, id, 'manage');
    return this.reviewersService.remove(reviewer.id);
  }

  private async add(request: Request, bodies: ReviewerBody[]) {
    const [reviewId, ...others] = new Set(
      bodies.map((body) => positiveId(body?.languageReview)),
    );
    if (!reviewId || others.length) {
      throw badRequest('languageReview must be one positive integer.');
    }
    const review = await this.reviews.findOne(reviewId);
    if (!review) {
      throw notFound(REVIEW_NOT_FOUND);
    }
    await this.access.require(
      request.user,
      review.languageId,
      'manage',
      REVIEW_NOT_FOUND,
    );
    return this.reviewersService.add(reviewId, bodies.map(emailOf));
  }

  private async reviewerFor(
    request: Request,
    id: string,
    action: ReviewAction,
  ): Promise<Reviewer> {
    const reviewerId = positiveId(id);
    const reviewer =
      reviewerId && (await this.reviewersService.findOne(reviewerId));
    if (!reviewer?.languageReview) {
      throw notFound(NOT_FOUND);
    }
    await this.access.require(
      request.user,
      reviewer.languageReview.languageId,
      action,
      NOT_FOUND,
    );
    return reviewer;
  }
}
