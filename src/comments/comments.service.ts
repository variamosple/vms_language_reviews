import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Comment } from './entities/comment.entity';

@Injectable()
export class CommentsService {
  constructor(
    @InjectRepository(Comment)
    private commentsRepository: Repository<Comment>,
  ) {}

  create(reviewId: number, content: string, authorName: string) {
    return this.commentsRepository.insert({
      content,
      authorName,
      date: new Date().toISOString().slice(0, 10),
      status: 'open',
      languageReview: { id: reviewId },
    });
  }

  findAll() {
    return this.commentsRepository.find();
  }

  /** With its review, which gives the language. */
  findOne(id: number) {
    return this.commentsRepository.findOne({
      where: { id },
      relations: ['languageReview'],
    });
  }

  updateStatus(id: number, status: string) {
    return this.commentsRepository.update({ id }, { status });
  }

  remove(id: number) {
    return this.commentsRepository.delete(id);
  }
}
