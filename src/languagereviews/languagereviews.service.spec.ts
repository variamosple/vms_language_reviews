import { HttpException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getMetadataArgsStorage } from 'typeorm';
import { Language } from '../access/entities/language.entity';
import { UserLanguage } from '../access/entities/user-language.entity';
import { User } from '../users/entities/user.entity';
import { LanguageReview } from './entities/languagereview.entity';
import { LanguagereviewsService } from './languagereviews.service';

const AUTHOR = { id: 'director', email: 'director@example.org' };

describe('LanguagereviewsService', () => {
  let service: LanguagereviewsService;
  let steps: string[];
  let language: Partial<Language> | null;
  let owner: Partial<User> | null;
  let reviews: number;

  const manager = {
    query: jest.fn(async (sql: string, parameters: unknown[]) => {
      steps.push(`${sql} ${JSON.stringify(parameters)}`);
    }),
    findOneBy: jest.fn(async (entity: unknown) => {
      steps.push(`read ${(entity as { name: string }).name}`);
      if (entity === Language) {
        return language;
      }
      if (entity === UserLanguage) {
        return owner && { userId: owner.id };
      }
      return owner;
    }),
    countBy: jest.fn(async () => {
      steps.push('count reviews');
      return reviews;
    }),
    save: jest.fn(async (_entity: unknown, review: unknown) => review),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    steps = [];
    language = { id: '12', stateAccept: 'ACTIVE' };
    owner = { id: 'owner', email: 'owner@example.org' };
    reviews = 0;
    const transaction = (run: (m: typeof manager) => unknown) => run(manager);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LanguagereviewsService,
        {
          provide: getRepositoryToken(LanguageReview),
          useValue: { manager: { transaction } },
        },
      ],
    }).compile();

    service = module.get<LanguagereviewsService>(LanguagereviewsService);
  });

  const refusal = async () => {
    const error = await service.create(12, AUTHOR).catch((e) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect(manager.save).not.toHaveBeenCalled();
    return (error as HttpException).getStatus();
  };

  it('takes the lock of the language before it reads anything', async () => {
    await service.create(12, AUTHOR);
    expect(steps[0]).toBe(
      "SELECT pg_advisory_xact_lock(hashtext('language_review'), $1) [12]",
    );
    expect(steps.slice(1, 3)).toEqual(['read Language', 'count reviews']);
  });

  it('starts the review for the owner of the language', async () => {
    await expect(service.create(12, AUTHOR)).resolves.toEqual({
      languageId: 12,
      status: 'review',
      languageOwner: 'owner',
      languageOwnerEmail: 'owner@example.org',
    });
  });

  it('starts it for its author when the language has no owner', async () => {
    owner = null;
    await expect(service.create(12, AUTHOR)).resolves.toMatchObject({
      languageOwner: 'director',
      languageOwnerEmail: 'director@example.org',
    });
  });

  it('refuses a second review of a language', async () => {
    reviews = 1;
    await expect(refusal()).resolves.toBe(409);
  });

  it('refuses a language that is absent or deleted', async () => {
    language = null;
    await expect(refusal()).resolves.toBe(404);
    language = { id: '12', stateAccept: 'DELETED' };
    await expect(refusal()).resolves.toBe(404);
  });
});

describe('What belongs to the other services', () => {
  it.each([
    [User, 'pub_user', ['id', 'name', 'email', 'is_enabled', 'is_deleted']],
    [Language, 'pub_language', ['id', 'stateAccept']],
    [
      UserLanguage,
      'pub_user_language',
      ['user_id', 'language_id', 'access_level'],
    ],
  ])('is read through its published view: %p', (entity, view, columns) => {
    const storage = getMetadataArgsStorage();
    const table = storage.tables.find(({ target }) => target === entity);
    // The schema is written: DB_SCHEMA only moves the tables of the service
    expect(table).toMatchObject({ schema: 'variamos', name: view });
    // Exactly the columns of the view: any other one would break each read
    const names = storage.columns
      .filter(({ target }) => target === entity)
      .map(({ options, propertyName }) => options.name ?? propertyName);
    expect(names).toEqual(columns);
  });
});
