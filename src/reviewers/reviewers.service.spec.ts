import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Reviewer } from './entities/reviewer.entity';
import { ReviewersService } from './reviewers.service';

describe('ReviewersService', () => {
  let service: ReviewersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewersService,
        // The repository is not reached: these tests only build the module
        { provide: getRepositoryToken(Reviewer), useValue: {} },
      ],
    }).compile();

    service = module.get<ReviewersService>(ReviewersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
