import { generateKeyPairSync, type KeyObject } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { initKeyStore } from '@variamosple/variamos-security';
import * as cookieParser from 'cookie-parser';
import { SignJWT } from 'jose';
import * as request from 'supertest';
import { ReviewAccessService } from '../access/review-access.service';
import { AppController } from '../app.controller';
import { AppService } from '../app.service';
import { CommentsController } from '../comments/comments.controller';
import { CommentsService } from '../comments/comments.service';
import { LanguagereviewsController } from '../languagereviews/languagereviews.controller';
import { LanguagereviewsService } from '../languagereviews/languagereviews.service';
import { ReviewersController } from '../reviewers/reviewers.controller';
import { ReviewersService } from '../reviewers/reviewers.service';
import { UsersController } from '../users/users.controller';
import { UsersService } from '../users/users.service';
import { SessionGuard } from './session.guard';

type Method = 'get' | 'post' | 'patch' | 'delete';

// Every route of the service but /health, which stays public
const ROUTES: [Method, string][] = [
  ['get', '/'],
  ['post', '/comments'],
  ['get', '/comments'],
  ['get', '/comments/1'],
  ['patch', '/comments/1'],
  ['delete', '/comments/1'],
  ['post', '/languagereviews'],
  ['get', '/languagereviews'],
  ['get', '/languagereviews/1'],
  ['get', '/languagereviews/language/1'],
  ['patch', '/languagereviews/1'],
  ['delete', '/languagereviews/1'],
  ['post', '/reviewers'],
  ['post', '/reviewers/bulk'],
  ['get', '/reviewers'],
  ['get', '/reviewers/1'],
  ['patch', '/reviewers/1'],
  ['delete', '/reviewers/1'],
  ['get', '/users'],
];

const crudService = () => ({
  create: jest.fn().mockResolvedValue({}),
  createMany: jest.fn().mockResolvedValue({}),
  findAll: jest.fn().mockResolvedValue([]),
  findOne: jest.fn().mockResolvedValue(null),
  findByLanguageId: jest.fn().mockResolvedValue(null),
  update: jest.fn().mockResolvedValue({}),
  remove: jest.fn().mockResolvedValue({}),
});

const usersService = {
  isRegistered: jest.fn().mockResolvedValue(true),
  search: jest.fn().mockResolvedValue([]),
  lookup: jest.fn().mockResolvedValue([]),
};

const rsaKeys = () =>
  generateKeyPairSync('rsa', { modulusLength: 2048 }) as {
    publicKey: KeyObject;
    privateKey: KeyObject;
  };

const platformKeys = rsaKeys();
const otherKeys = rsaKeys();

const token = ({
  expiresInSeconds = 3600,
  key = platformKeys.privateKey,
}: { expiresInSeconds?: number; key?: KeyObject } = {}) => {
  // The claims of a session token of the admin service, set in the payload:
  // the TypeScript of this project does not see the setters of SignJWT
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    sub: 'user-1',
    name: 'Kit User',
    userName: 'kit-user',
    email: 'kit-user@example.org',
    roles: ['Language developer'],
    permissions: [],
    iss: 'variamos_ms_admin',
    aud: ['variamos-platform', 'localhost'],
    iat: now,
    exp: now + expiresInSeconds,
  })
    .setProtectedHeader({ alg: 'RS256' })
    .sign(key);
};

describe('SessionGuard on every route', () => {
  let app: INestApplication;
  let keyFolder: string;

  beforeAll(async () => {
    keyFolder = mkdtempSync(join(tmpdir(), 'reviews-keys-'));
    const publicKeyPath = join(keyFolder, 'public.pem');
    writeFileSync(
      publicKeyPath,
      platformKeys.publicKey.export({ type: 'spki', format: 'pem' }),
    );
    process.env.VARIAMOS_PUBLIC_KEY_PATH = publicKeyPath;
    process.env.VARIAMOS_JWT_CLAIMS_MODE = 'enforce';
    await initKeyStore();

    const moduleRef = await Test.createTestingModule({
      controllers: [
        AppController,
        CommentsController,
        LanguagereviewsController,
        ReviewersController,
        UsersController,
      ],
      providers: [
        AppService,
        {
          provide: getDataSourceToken(),
          useValue: { query: jest.fn().mockResolvedValue([]) },
        },
        { provide: CommentsService, useValue: crudService() },
        { provide: LanguagereviewsService, useValue: crudService() },
        { provide: ReviewersService, useValue: crudService() },
        {
          provide: ReviewAccessService,
          useValue: { require: jest.fn(), requireAll: jest.fn() },
        },
        { provide: UsersService, useValue: usersService },
        { provide: APP_GUARD, useClass: SessionGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    rmSync(keyFolder, { recursive: true, force: true });
    delete process.env.VARIAMOS_PUBLIC_KEY_PATH;
    delete process.env.VARIAMOS_JWT_CLAIMS_MODE;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    usersService.isRegistered.mockResolvedValue(true);
  });

  it.each(ROUTES)('%s %s without a token: 401', async (method, path) => {
    const answer = await request(app.getHttpServer())[method](path);
    expect(answer.status).toBe(401);
    expect(answer.body.errorCode).toBe(401);
  });

  it.each(ROUTES)(
    '%s %s with a token signed by another key: 401',
    async (method, path) => {
      const forged = await token({ key: otherKeys.privateKey });
      const answer = await request(app.getHttpServer())
        [method](path)
        .set('Authorization', `Bearer ${forged}`);
      expect(answer.status).toBe(401);
    },
  );

  it('refuses an expired token', async () => {
    const expired = await token({ expiresInSeconds: -3600 });
    await request(app.getHttpServer())
      .get('/languagereviews/language/1')
      .set('Authorization', `Bearer ${expired}`)
      .expect(401);
  });

  it('lets /health through without a token', async () => {
    const answer = await request(app.getHttpServer()).get('/health');
    expect(answer.status).toBe(200);
    expect(answer.body.serviceName).toBe('vms_language_reviews');
  });

  it('lets a session through, in the header', async () => {
    await request(app.getHttpServer())
      .get('/languagereviews/language/1')
      .set('Authorization', `Bearer ${await token()}`)
      .expect(200);
  });

  it('lets a session through, in the cookie of the platform', async () => {
    await request(app.getHttpServer())
      .get('/languagereviews/language/1')
      .set('Cookie', `authToken=${await token()}`)
      .expect(200);
  });

  it('refuses a forged cookie', async () => {
    const forged = await token({ key: otherKeys.privateKey });
    await request(app.getHttpServer())
      .get('/languagereviews/language/1')
      .set('Cookie', `authToken=${forged}`)
      .expect(401);
  });

  it('accepts a token signed with the previous key during rotation', async () => {
    const previousKeyPath = join(keyFolder, 'previous-public.pem');
    writeFileSync(
      previousKeyPath,
      otherKeys.publicKey.export({ type: 'spki', format: 'pem' }),
    );
    const thirdKeys = rsaKeys();
    process.env.VARIAMOS_PREVIOUS_PUBLIC_KEY_PATH = previousKeyPath;
    try {
      await initKeyStore();
      const fromPrevious = await token({ key: otherKeys.privateKey });
      await request(app.getHttpServer())
        .get('/languagereviews/language/1')
        .set('Authorization', `Bearer ${fromPrevious}`)
        .expect(200);

      const fromUnknown = await token({ key: thirdKeys.privateKey });
      await request(app.getHttpServer())
        .get('/languagereviews/language/1')
        .set('Authorization', `Bearer ${fromUnknown}`)
        .expect(401);
    } finally {
      delete process.env.VARIAMOS_PREVIOUS_PUBLIC_KEY_PATH;
      await initKeyStore();
    }
  });

  it.each([
    ['post', '/users'],
    ['get', '/users/user-1'],
    ['patch', '/users/user-1'],
    ['delete', '/users/user-1'],
  ] as [Method, string][])(
    '%s %s is gone, even with a session: 404',
    async (method, path) => {
      await request(app.getHttpServer())
        [method](path)
        .set('Authorization', `Bearer ${await token()}`)
        .expect(404);
    },
  );

  describe('GET /users with a session', () => {
    const get = async (query: string) =>
      request(app.getHttpServer())
        .get(`/users${query}`)
        .set('Authorization', `Bearer ${await token()}`);

    it('no longer lists every account: 400 without a filter', async () => {
      expect((await get('')).status).toBe(400);
      expect(usersService.search).not.toHaveBeenCalled();
      expect(usersService.lookup).not.toHaveBeenCalled();
    });

    it('searches with 3 characters at least, 10 results at most', async () => {
      expect((await get('?search=an')).status).toBe(400);
      expect((await get('?search=%20an%20')).status).toBe(400);
      expect((await get('?search=ana')).status).toBe(200);
      expect(usersService.search).toHaveBeenCalledWith('ana', 10);
    });

    it('looks up the accounts asked for by identifier or address', async () => {
      const answer = await get('?id=u1&id=u2&email=a@example.org');
      expect(answer.status).toBe(200);
      expect(usersService.lookup).toHaveBeenCalledWith(
        ['u1', 'u2'],
        ['a@example.org'],
      );
    });

    it('refuses more than 50 identifiers and addresses', async () => {
      const ids = Array.from({ length: 51 }, (_, i) => `id=u${i}`).join('&');
      expect((await get(`?${ids}`)).status).toBe(400);
      expect(usersService.lookup).not.toHaveBeenCalled();
    });

    it('refuses a parameter that is not a string', async () => {
      expect((await get('?id[a]=b')).status).toBe(400);
    });

    it('refuses a session that is not an account, as a guest: 403', async () => {
      usersService.isRegistered.mockResolvedValue(false);
      expect((await get('?search=ana')).status).toBe(403);
      expect(usersService.isRegistered).toHaveBeenCalledWith('user-1');
      expect(usersService.search).not.toHaveBeenCalled();
    });
  });
});
