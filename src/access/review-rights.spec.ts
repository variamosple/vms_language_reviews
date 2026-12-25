import { ExecutionContext, INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { CommentsController } from '../comments/comments.controller';
import { CommentsService } from '../comments/comments.service';
import { LanguagereviewsController } from '../languagereviews/languagereviews.controller';
import { LanguagereviewsService } from '../languagereviews/languagereviews.service';
import { ReviewersController } from '../reviewers/reviewers.controller';
import { ReviewersService } from '../reviewers/reviewers.service';
import { ReviewAccessService } from './review-access.service';
import { LanguageLink } from './review-rules';

type Method = 'get' | 'post' | 'patch' | 'delete';
type Profile = keyof typeof PROFILES;

const DIRECTOR = ['languages::get::all', 'languages::publish::pending'];

/** The link of each profile with the language, and its permissions. */
const PROFILES = {
  owner: { link: { accessLevel: 'OWNER' }, permissions: [] },
  collaborator: { link: { accessLevel: 'SHARED' }, permissions: [] },
  reviewer: { link: { isReviewer: true }, permissions: [] },
  director: { link: {}, permissions: DIRECTOR },
  other: { link: {}, permissions: ['languages::query', 'languages::create'] },
};
const ALL = Object.keys(PROFILES) as Profile[];

const LANGUAGE_ID = 12;
const review = { id: 3, languageId: LANGUAGE_ID, status: 'review' };

const PARTIES: Profile[] = ['owner', 'collaborator', 'reviewer', 'director'];
const MANAGERS: Profile[] = ['owner', 'director'];
const ONLY_DIRECTOR: Profile[] = ['director'];

const newReviewer = { email: 'a@example.org', languageReview: 3 };
const ROUTES: [Method, string, unknown, Profile[]][] = [
  ['post', '/languagereviews', { languageId: LANGUAGE_ID }, MANAGERS],
  ['get', '/languagereviews', undefined, ONLY_DIRECTOR],
  ['get', '/languagereviews/3', undefined, PARTIES],
  ['get', '/languagereviews/language/12', undefined, PARTIES],
  ['patch', '/languagereviews/3', { status: 'approved' }, ONLY_DIRECTOR],
  ['delete', '/languagereviews/3', undefined, MANAGERS],
  ['post', '/reviewers', newReviewer, MANAGERS],
  ['post', '/reviewers/bulk', [newReviewer], MANAGERS],
  ['get', '/reviewers', undefined, ONLY_DIRECTOR],
  ['get', '/reviewers/5', undefined, PARTIES],
  ['patch', '/reviewers/5', { email: 'b@example.org' }, MANAGERS],
  ['delete', '/reviewers/5', undefined, MANAGERS],
  ['post', '/comments', { content: 'text', languageReview: 3 }, PARTIES],
  ['get', '/comments', undefined, ONLY_DIRECTOR],
  ['get', '/comments/7', undefined, PARTIES],
  ['patch', '/comments/7', { status: 'solved' }, PARTIES],
  ['delete', '/comments/7', undefined, ONLY_DIRECTOR],
];
const LISTS = ['/languagereviews', '/reviewers', '/comments'];
const isList = (method: Method, path: string) =>
  method === 'get' && LISTS.includes(path);

describe('Who does what with a review', () => {
  let app: INestApplication;
  let state: string | undefined;
  let profile: Profile;
  let permissions: string[] | undefined;

  const reviews = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    findByLanguageId: jest.fn(),
    updateStatus: jest.fn(),
    remove: jest.fn(),
  };
  const reviewers = {
    add: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };
  const comments = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    updateStatus: jest.fn(),
    remove: jest.fn(),
  };

  const writes = () => [
    reviews.create,
    reviews.updateStatus,
    reviews.remove,
    reviewers.add,
    reviewers.update,
    reviewers.remove,
    comments.create,
    comments.updateStatus,
    comments.remove,
  ];

  beforeAll(async () => {
    // The real decision, without the database: only the lookup is replaced
    const access = new ReviewAccessService(null, null);
    jest
      .spyOn(access, 'link')
      .mockImplementation(async (userId, languageId): Promise<LanguageLink> => {
        expect(userId).toBe('user-1');
        return languageId === LANGUAGE_ID && state !== undefined
          ? { state, ...PROFILES[profile].link }
          : {};
      });
    const session = {
      canActivate: (context: ExecutionContext) => {
        context.switchToHttp().getRequest().user = {
          id: 'user-1',
          name: 'Session Name',
          user: 'session-user',
          email: 'session@example.org',
          permissions: permissions ?? PROFILES[profile].permissions,
        };
        return true;
      },
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [
        CommentsController,
        LanguagereviewsController,
        ReviewersController,
      ],
      providers: [
        { provide: ReviewAccessService, useValue: access },
        { provide: LanguagereviewsService, useValue: reviews },
        { provide: ReviewersService, useValue: reviewers },
        { provide: CommentsService, useValue: comments },
        { provide: APP_GUARD, useValue: session },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    state = 'ACTIVE';
    profile = 'other';
    permissions = undefined;
    [reviews, reviewers, comments].forEach((service) =>
      Object.values(service).forEach((mock) => mock.mockReset()),
    );
    reviews.findOne.mockImplementation(async (id) =>
      id === 3 ? review : null,
    );
    reviewers.findOne.mockImplementation(async (id) =>
      id === 5 ? { id, email: 'a@example.org', languageReview: review } : null,
    );
    comments.findOne.mockImplementation(async (id) =>
      id === 7 ? { id, content: 'text', languageReview: review } : null,
    );
  });

  const send = (method: Method, path: string, body?: unknown) =>
    request(app.getHttpServer())
      [method](path)
      .send(body as object);

  const expectNoWrite = () =>
    writes().forEach((write) => expect(write).not.toHaveBeenCalled());

  describe.each(ROUTES)('%s %s', (method, path, body, allowed) => {
    it.each(ALL)('active language, %s', async (who) => {
      profile = who;
      const answer = await send(method, path, body);
      if (allowed.includes(who)) {
        expect(answer.status).toBe(method === 'post' ? 201 : 200);
      } else {
        expect(answer.status).toBe(403);
        expect(answer.body.errorCode).toBe(403);
        expectNoWrite();
      }
    });

    it('private language: hidden from another account only', async () => {
      state = 'PENDING';
      expect((await send(method, path, body)).status).toBe(
        isList(method, path) ? 403 : 404,
      );
      expectNoWrite();
      for (const who of ALL.filter((name) => name !== 'other')) {
        profile = who;
        const { status } = await send(method, path, body);
        expect(status).toBe(
          !allowed.includes(who) ? 403 : method === 'post' ? 201 : 200,
        );
      }
    });

    it.each(['DELETED', undefined])(
      'language in the state %s: the director only',
      async (gone) => {
        state = gone;
        for (const who of ALL.filter((name) => name !== 'director')) {
          profile = who;
          expect((await send(method, path, body)).status).toBe(
            isList(method, path) ? 403 : 404,
          );
        }
        expectNoWrite();
        profile = 'director';
        expect((await send(method, path, body)).status).toBeLessThan(300);
      },
    );
  });

  it('reading everything gives no right to write', async () => {
    permissions = ['languages::get::all'];
    for (const [method, path, body] of ROUTES) {
      const { status } = await send(method, path, body);
      expect(status).toBe(method === 'get' ? 200 : 403);
    }
    expectNoWrite();
  });

  it.each([
    ['get', '/languagereviews/99', undefined, 'Review not found.'],
    ['get', '/languagereviews/abc', undefined, 'Review not found.'],
    ['get', '/languagereviews/language/x', undefined, 'Language not found.'],
    ['delete', '/reviewers/99', undefined, 'Reviewer not found.'],
    ['delete', '/comments/99', undefined, 'Comment not found.'],
    [
      'post',
      '/comments',
      { content: 'a', languageReview: 99 },
      'Review not found.',
    ],
  ] as [Method, string, unknown, string][])(
    '%s %s: unknown gives the answer of a hidden one',
    async (method, path, body, message) => {
      profile = 'director';
      const answer = await send(method, path, body);
      expect(answer.status).toBe(404);
      expect(answer.body).toEqual({ errorCode: 404, message });
    },
  );

  it('answers a hidden and an unknown review alike', async () => {
    state = 'PENDING';
    const hidden = await send('get', '/languagereviews/3');
    const unknown = await send('get', '/languagereviews/99');
    expect(hidden.body).toEqual(unknown.body);
  });

  describe('what the body cannot choose', () => {
    beforeEach(() => {
      profile = 'director';
    });

    it('the author, the date and the status of a comment', async () => {
      await send('post', '/comments', {
        id: 7,
        content: 'text',
        languageReview: 3,
        authorName: 'Somebody Else',
        date: '2001-01-01',
        status: 'solved',
      }).expect(201);
      expect(comments.create).toHaveBeenCalledWith(3, 'text', 'Session Name');
    });

    it('the identifier, the owner and the status of a review', async () => {
      await send('post', '/languagereviews', {
        id: 3,
        languageId: '12',
        languageOwner: 'somebody',
        languageOwnerEmail: 'somebody@example.org',
        status: 'approved',
      }).expect(201);
      expect(reviews.create).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          id: 'user-1',
          email: 'session@example.org',
        }),
      );
    });

    it('anything but the status or the address in a change', async () => {
      await send('patch', '/comments/7', {
        status: 'open',
        content: 'other',
        authorName: 'x',
        languageReview: 9,
      }).expect(200);
      expect(comments.updateStatus).toHaveBeenCalledWith(7, 'open');

      await send('patch', '/languagereviews/3', {
        status: 'rejected',
        languageId: 9,
      }).expect(200);
      expect(reviews.updateStatus).toHaveBeenCalledWith(3, 'rejected');

      await send('patch', '/reviewers/5', {
        email: 'b@example.org',
        languageReview: 9,
      }).expect(200);
      expect(reviewers.update).toHaveBeenCalledWith(5, 3, 'b@example.org');
    });
  });

  it.each([
    ['post', '/languagereviews', {}],
    ['post', '/languagereviews', { languageId: '1 OR 1=1' }],
    ['patch', '/languagereviews/3', { status: 'other' }],
    ['post', '/reviewers', { languageReview: 3 }],
    ['post', '/reviewers', { email: {}, languageReview: 3 }],
    ['post', '/reviewers', { email: 'a@example.org' }],
    ['post', '/reviewers/bulk', {}],
    ['post', '/reviewers/bulk', []],
    [
      'post',
      '/reviewers/bulk',
      [newReviewer, { ...newReviewer, languageReview: 4 }],
    ],
    ['post', '/reviewers/bulk', Array(51).fill(newReviewer)],
    ['post', '/comments', { content: '  ', languageReview: 3 }],
    ['post', '/comments', { content: 'text' }],
    ['patch', '/comments/7', { content: 'other' }],
  ] as [Method, string, unknown][])(
    '%s %s with a wrong body: 400',
    async (method, path, body) => {
      profile = 'director';
      await send(method, path, body).expect(400);
      expectNoWrite();
    },
  );
});
