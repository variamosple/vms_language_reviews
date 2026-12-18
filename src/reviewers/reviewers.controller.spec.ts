import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Reviewer } from './entities/reviewer.entity';
import { ReviewersController } from './reviewers.controller';
import { ReviewersService } from './reviewers.service';

describe('ReviewersController', () => {
  let controller: ReviewersController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReviewersController],
      providers: [
        ReviewersService,
        // The repository is not reached: these tests only build the module
        { provide: getRepositoryToken(Reviewer), useValue: {} },
      ],
    }).compile();

    controller = module.get<ReviewersController>(ReviewersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
