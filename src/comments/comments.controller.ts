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
import { CommentsService } from './comments.service';
import { Comment } from './entities/comment.entity';

const NOT_FOUND = 'Comment not found.';
const REVIEW_NOT_FOUND = 'Review not found.';
const STATUSES = ['open', 'solved'];

/** Who does what: `access/review-rules.ts`. */
@Controller('comments')
export class CommentsController {
  constructor(
    private readonly commentsService: CommentsService,
    private readonly reviews: LanguagereviewsService,
    private readonly access: ReviewAccessService,
  ) {}

  /**
   * Only `languageReview` and `content` are read: the author is the account
   * of the session, and the date is the one of the server.
   */
  @Post()
  async create(
    @Req() request: Request,
    @Body() body: { languageReview?: unknown; content?: unknown },
  ) {
    const reviewId = positiveId(body?.languageReview);
    if (reviewId === null) {
      throw badRequest('languageReview must be a positive integer.');
    }
    const review = await this.reviews.findOne(reviewId);
    if (!review) {
      throw notFound(REVIEW_NOT_FOUND);
    }
    await this.access.require(
      request.user,
      review.languageId,
      'comment',
      REVIEW_NOT_FOUND,
    );

    const content = body.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw badRequest('content must be a text.');
    }
    const author = request.user;
    return this.commentsService.create(
      reviewId,
      content,
      author.name || author.user,
    );
  }

  @Get()
  findAll(@Req() request: Request) {
    this.access.requireAll(request.user);
    return this.commentsService.findAll();
  }

  @Get(':id')
  async findOne(@Req() request: Request, @Param('id') id: string) {
    const {
      content,
      date,
      status,
      authorName,
      id: commentId,
    } = await this.commentFor(request, id, 'read');
    return { id: commentId, content, date, status, authorName };
  }

  /** The status only: what an account wrote is not changed. */
  @Patch(':id')
  async update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: { status?: unknown },
  ) {
    const comment = await this.commentFor(request, id, 'comment');
    const status = body?.status;
    if (typeof status !== 'string' || !STATUSES.includes(status)) {
      throw badRequest(`status must be one of: ${STATUSES.join(', ')}.`);
    }
    return this.commentsService.updateStatus(comment.id, status);
  }

  /**
   * The table keeps the name of the author, not the identifier: an author
   * cannot be recognized, so only the director deletes a comment.
   */
  @Delete(':id')
  async remove(@Req() request: Request, @Param('id') id: string) {
    const comment = await this.commentFor(request, id, 'moderate');
    return this.commentsService.remove(comment.id);
  }

  private async commentFor(
    request: Request,
    id: string,
    action: ReviewAction,
  ): Promise<Comment> {
    const commentId = positiveId(id);
    const comment =
      commentId && (await this.commentsService.findOne(commentId));
    if (!comment?.languageReview) {
      throw notFound(NOT_FOUND);
    }
    await this.access.require(
      request.user,
      comment.languageReview.languageId,
      action,
      NOT_FOUND,
    );
    return comment;
  }
}
