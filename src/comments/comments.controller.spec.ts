import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ReviewAccessService } from '../access/review-access.service';
import { LanguagereviewsService } from '../languagereviews/languagereviews.service';
import { Comment } from './entities/comment.entity';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';

describe('CommentsController', () => {
  let controller: CommentsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CommentsController],
      providers: [
        { provide: ReviewAccessService, useValue: {} },
        { provide: LanguagereviewsService, useValue: {} },
        CommentsService,
        // The repository is not reached: these tests only build the module
        { provide: getRepositoryToken(Comment), useValue: {} },
      ],
    }).compile();

    controller = module.get<CommentsController>(CommentsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
