import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { LanguageReview } from './entities/languagereview.entity';
import { LanguagereviewsService } from './languagereviews.service';

describe('LanguagereviewsService', () => {
  let service: LanguagereviewsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LanguagereviewsService,
        // The repository is not reached: these tests only build the module
        { provide: getRepositoryToken(LanguageReview), useValue: {} },
      ],
    }).compile();

    service = module.get<LanguagereviewsService>(LanguagereviewsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
