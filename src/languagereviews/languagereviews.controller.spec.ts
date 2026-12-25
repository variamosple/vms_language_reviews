import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ReviewAccessService } from '../access/review-access.service';
import { LanguageReview } from './entities/languagereview.entity';
import { LanguagereviewsController } from './languagereviews.controller';
import { LanguagereviewsService } from './languagereviews.service';

describe('LanguagereviewsController', () => {
  let controller: LanguagereviewsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [LanguagereviewsController],
      providers: [
        { provide: ReviewAccessService, useValue: {} },
        LanguagereviewsService,
        // The repository is not reached: these tests only build the module
        { provide: getRepositoryToken(LanguageReview), useValue: {} },
      ],
    }).compile();

    controller = module.get<LanguagereviewsController>(
      LanguagereviewsController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
