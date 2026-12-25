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
import { LanguagereviewsService } from './languagereviews.service';
import { LanguageReview } from './entities/languagereview.entity';

const NOT_FOUND = 'Review not found.';
const STATUSES = ['review', 'approved', 'rejected'];

/** Who does what: `access/review-rules.ts`. */
@Controller('languagereviews')
export class LanguagereviewsController {
  constructor(
    private readonly languagereviewsService: LanguagereviewsService,
    private readonly access: ReviewAccessService,
  ) {}

  /** Only `languageId` is read: the owner comes from the database. */
  @Post()
  async create(
    @Req() request: Request,
    @Body() body: { languageId?: unknown },
  ) {
    const languageId = positiveId(body?.languageId);
    if (languageId === null) {
      throw badRequest('languageId must be a positive integer.');
    }
    await this.access.require(request.user, languageId, 'manage');
    return this.languagereviewsService.create(languageId, request.user);
  }

  @Get()
  findAll(@Req() request: Request) {
    this.access.requireAll(request.user);
    return this.languagereviewsService.findAll();
  }

  @Get(':id')
  findOne(@Req() request: Request, @Param('id') id: string) {
    return this.reviewFor(request, id, 'read');
  }

  /** 200 with an empty body when the language has no review. */
  @Get('/language/:languageId')
  async findByLanguageId(
    @Req() request: Request,
    @Param('languageId') id: string,
  ) {
    const languageId = positiveId(id);
    if (languageId === null) {
      throw notFound('Language not found.');
    }
    await this.access.require(request.user, languageId, 'read');
    return this.languagereviewsService.findByLanguageId(languageId);
  }

  /** The status only. */
  @Patch(':id')
  async update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: { status?: unknown },
  ) {
    const review = await this.reviewFor(request, id, 'moderate');
    const status = body?.status;
    if (typeof status !== 'string' || !STATUSES.includes(status)) {
      throw badRequest(`status must be one of: ${STATUSES.join(', ')}.`);
    }
    return this.languagereviewsService.updateStatus(review.id, status);
  }

  @Delete(':id')
  async remove(@Req() request: Request, @Param('id') id: string) {
    const review = await this.reviewFor(request, id, 'manage');
    return this.languagereviewsService.remove(review.id);
  }

  private async reviewFor(
    request: Request,
    id: string,
    action: ReviewAction,
  ): Promise<LanguageReview> {
    const reviewId = positiveId(id);
    const review =
      reviewId && (await this.languagereviewsService.findOne(reviewId));
    if (!review) {
      throw notFound(NOT_FOUND);
    }
    await this.access.require(
      request.user,
      review.languageId,
      action,
      NOT_FOUND,
    );
    return review;
  }
}
