import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

/** A query builder whose every step returns itself, ending with `rows`. */
const queryBuilder = (rows: Partial<User>[]) => {
  const builder: Record<string, jest.Mock> = {};
  for (const step of [
    'select',
    'where',
    'andWhere',
    'orWhere',
    'orderBy',
    'limit',
  ]) {
    builder[step] = jest.fn().mockReturnValue(builder);
  }
  builder.getMany = jest.fn().mockResolvedValue(rows);
  return builder;
};

describe('UsersService', () => {
  let service: UsersService;
  let builder: ReturnType<typeof queryBuilder>;
  const repository = { createQueryBuilder: jest.fn(), count: jest.fn() };

  const withRows = async (rows: Partial<User>[]) => {
    builder = queryBuilder(rows);
    repository.createQueryBuilder.mockReturnValue(builder);
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: repository },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('knows an active account from a guest session', async () => {
    repository.count.mockResolvedValue(1);
    await expect(service.isRegistered('u1')).resolves.toBe(true);
    expect(repository.count).toHaveBeenCalledWith({
      where: { id: 'u1', isEnabled: true, isDeleted: false },
    });
    repository.count.mockResolvedValue(0);
    await expect(service.isRegistered('guest-id')).resolves.toBe(false);
    await expect(service.isRegistered(undefined)).resolves.toBe(false);
  });

  it('searches active accounts by name, identifier and name only', async () => {
    await withRows([{ id: 'u1', name: 'Ana', email: 'ana@example.org' }]);
    await expect(service.search('an', 10)).resolves.toEqual([
      { id: 'u1', name: 'Ana' },
    ]);
    expect(builder.select).toHaveBeenCalledWith(['u.id', 'u.name']);
    expect(builder.andWhere).toHaveBeenCalledWith('u.isEnabled = true');
    expect(builder.andWhere).toHaveBeenCalledWith('u.isDeleted = false');
    expect(builder.limit).toHaveBeenCalledWith(10);
  });

  it('matches %, _ and \\ as themselves in a search', async () => {
    await withRows([]);
    await service.search('a%_\\b', 10);
    expect(builder.where).toHaveBeenCalledWith('u.name ILIKE :pattern', {
      pattern: '%a\\%\\_\\\\b%',
    });
  });

  it('gives an address back only when it was asked, as it was asked', async () => {
    await withRows([
      { id: 'u1', name: 'Owner', email: 'owner@example.org' },
      { id: 'u2', name: 'Reviewer', email: 'reviewer@example.org' },
    ]);
    await expect(
      service.lookup(['u1'], ['Reviewer@Example.org']),
    ).resolves.toEqual([
      { id: 'u1', name: 'Owner' },
      { id: 'u2', name: 'Reviewer', email: 'Reviewer@Example.org' },
    ]);
  });

  it('reads nothing when nothing is asked', async () => {
    await expect(service.lookup([], [])).resolves.toEqual([]);
    expect(repository.createQueryBuilder).not.toHaveBeenCalled();
  });
});
