import { Controller, Get, Module, OnApplicationShutdown } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { configureApplication } from './configure-application';

let events: string[];
let release: () => void;
let entered: Promise<void>;
let enter: () => void;

@Controller()
class SlowController {
  @Get('slow')
  async slow(): Promise<string> {
    enter();
    await new Promise<void>((resolve) => (release = resolve));
    events.push('answered');
    return 'done';
  }
}

// Stands for the database pool, which TypeORM closes in the same hook
@Module({ controllers: [SlowController] })
class TestModule implements OnApplicationShutdown {
  onApplicationShutdown(): void {
    events.push('pool closed');
  }
}

const createApplication = async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [TestModule],
  }).compile();
  return moduleRef.createNestApplication();
};

// No real signal here: Nest sends it again to the process once closed, which
// would end the test runner. The listeners show that it is followed.
describe('configureApplication', () => {
  beforeEach(() => {
    events = [];
    entered = new Promise<void>((resolve) => (enter = resolve));
  });

  it.each(['SIGTERM', 'SIGINT'])(
    'listens to %s until it is closed',
    async (signal) => {
      const before = process.listenerCount(signal);
      const app = await createApplication();
      configureApplication(app);
      await app.init();
      expect(process.listenerCount(signal)).toBe(before + 1);

      await app.close();
      expect(process.listenerCount(signal)).toBe(before);
    },
  );

  it('answers a request in progress before it closes the rest', async () => {
    const app = await createApplication();
    configureApplication(app);
    await app.listen(0);
    const answer = request(app.getHttpServer())
      .get('/slow')
      .then((res) => res.text);
    await entered;

    const stopped = app.close();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(events).toEqual([]);
    release();

    expect(await answer).toBe('done');
    await stopped;
    expect(events).toEqual(['answered', 'pool closed']);
  });
});
