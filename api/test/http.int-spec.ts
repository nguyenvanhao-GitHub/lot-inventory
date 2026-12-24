import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request, { Agent } from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { hashPassword } from '../src/auth/password';
import { addDays, businessDay } from '../src/common/clock';
import { clearData, testDatabaseUrl } from './support/test-database';

const PASSWORD = 'Mat-khau-dung-1';

interface Entity {
  id: string;
}

/** Đi qua HTTP thật: cookie, phân quyền, kiểm tra dữ liệu và định dạng lỗi. */
describe('API', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  let keeper: Agent;
  let manager: Agent;

  const server = () => app.getHttpServer();
  const idOf = (response: { body: unknown }) => (response.body as Entity).id;

  const login = async (email: string): Promise<Agent> => {
    const agent = request.agent(server());
    await agent.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
    return agent;
  };
  const post = (agent: Agent, path: string, body: object) =>
    agent.post(path).set('Idempotency-Key', randomUUID()).send(body);

  const createStock = async (quantity: number) => {
    const warehouseId = idOf(
      await manager.post('/api/warehouses').send({ code: 'hn', name: 'Hà Nội' }).expect(201),
    );
    const productId = idOf(
      await manager
        .post('/api/products')
        .send({ sku: 'SUA-01', name: 'Sữa hộp', unit: 'hộp' })
        .expect(201),
    );
    const lotId = idOf(
      await keeper
        .post('/api/lots')
        .send({ productId, lotCode: 'A-01', expiresOn: addDays(businessDay(), 10) })
        .expect(201),
    );
    await post(keeper, '/api/receipts', { warehouseId, lines: [{ lotId, quantity }] }).expect(201);
    return { warehouseId, productId, lotId };
  };

  beforeAll(async () => {
    testDatabaseUrl();
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    await db.runMigrations();
  });
  afterAll(() => app.close());

  beforeEach(async () => {
    await clearData(db);
    const hash = await hashPassword(PASSWORD);
    await db.query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ('kho@example.com', $1, 'Thủ kho', 'KEEPER'), ('ql@example.com', $1, 'Quản lý', 'MANAGER')`,
      [hash],
    );
    [keeper, manager] = [await login('kho@example.com'), await login('ql@example.com')];
  });

  describe('FR-01: đăng nhập', () => {
    it('phiên nằm trong cookie httpOnly và không trả về mật khẩu', async () => {
      const response = await request(server())
        .post('/api/auth/login')
        .send({ email: ' KHO@example.com'.trim(), password: PASSWORD })
        .expect(200);
      expect(response.headers['set-cookie'][0]).toMatch(/^session=.+HttpOnly; SameSite=Lax/);
      expect(Object.keys(response.body as object).sort()).toEqual([
        'email',
        'fullName',
        'id',
        'role',
      ]);
    });

    it('sai mật khẩu và email không tồn tại nhận cùng một lỗi', async () => {
      const attempt = (email: string) =>
        request(server()).post('/api/auth/login').send({ email, password: 'sai' }).expect(401);
      const [wrong, unknown] = [await attempt('kho@example.com'), await attempt('la@example.com')];
      expect(wrong.body).toEqual(unknown.body);
    });

    it('sai 5 lần thì bị chặn, kể cả lần sau nhập đúng', async () => {
      const attempt = (password: string) =>
        request(server()).post('/api/auth/login').send({ email: 'khoa@example.com', password });
      for (let i = 0; i < 5; i++) await attempt('sai').expect(401);
      const blocked = await attempt(PASSWORD).expect(429);
      expect(blocked.body).toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
    });

    it('đăng xuất hoặc bị khóa tài khoản thì không dùng được nữa', async () => {
      await keeper.get('/api/auth/me').expect(200);
      await keeper.post('/api/auth/logout').expect(204);
      await keeper.get('/api/auth/me').expect(401);

      await db.query(`UPDATE users SET is_active = false`);
      await manager.get('/api/auth/me').expect(401);
    });
  });

  it('chưa đăng nhập thì mọi API đều bị chặn, trừ health', async () => {
    await request(server()).get('/api/health').expect(200);
    for (const path of ['products', 'stock', 'documents', 'alerts', 'reports/reconciliation']) {
      await request(server()).get(`/api/${path}`).expect(401);
    }
  });

  it('thủ kho không làm được việc của quản lý', async () => {
    const id = randomUUID();
    const calls = [
      keeper.post('/api/products').send({}),
      keeper.patch(`/api/products/${id}`).send({}),
      keeper.post('/api/warehouses').send({}),
      keeper.patch(`/api/warehouses/${id}`).send({}),
      post(keeper, '/api/disposals', {}),
      post(keeper, `/api/documents/${id}/reverse`, {}),
      keeper.get('/api/reports/stock-flow'),
      keeper.get('/api/reports/reconciliation'),
      keeper.get('/api/alerts'),
    ];
    for (const call of calls) expect((await call).status).toBe(403);
  });

  it('nhập, gợi ý, xuất, xem lịch sử rồi đảo phiếu', async () => {
    const { warehouseId, productId, lotId } = await createStock(10);

    const suggestion = await keeper
      .get('/api/stock/suggestions')
      .query({ warehouseId, productId, quantity: 4 })
      .expect(200);
    expect(suggestion.body).toMatchObject({ lines: [{ lotId, quantity: 4 }], shortage: 0 });

    const issue = await post(keeper, '/api/issues', {
      warehouseId,
      lines: [{ lotId, quantity: 4 }],
    }).expect(201);
    expect(issue.body).toMatchObject({
      type: 'ISSUE',
      warehouseCode: 'HN',
      createdBy: 'Thủ kho',
      lines: [{ lotCode: 'A-01', quantity: -4, balanceAfter: 6 }],
    });

    const documentId = idOf(issue);
    await post(manager, `/api/documents/${documentId}/reverse`, { note: 'Nhầm' }).expect(201);
    const reversed = await keeper.get(`/api/documents/${documentId}`).expect(200);
    expect((reversed.body as { reversedByCode: string }).reversedByCode).toMatch(/^PK\d{6}$/);

    const history = await keeper.get(`/api/lots/${lotId}/movements`).expect(200);
    const steps = history.body as { quantity: number; balanceAfter: number }[];
    expect(steps.map((s) => [s.quantity, s.balanceAfter])).toEqual([
      [4, 10],
      [-4, 6],
      [10, 10],
    ]);
  });

  it('thiếu hàng thì trả 409 kèm số còn lại của từng lô', async () => {
    const { warehouseId, lotId } = await createStock(3);
    const response = await post(keeper, '/api/issues', {
      warehouseId,
      lines: [{ lotId, quantity: 5 }],
    }).expect(409);
    expect(response.body).toEqual({
      code: 'INSUFFICIENT_STOCK',
      message: 'Không đủ hàng: lô A-01 còn 3',
      details: [{ lotId, lotCode: 'A-01', requested: 5, available: 3 }],
    });
  });

  it('FR-13: lọc lô sắp hết hạn', async () => {
    await createStock(3);
    const rows = async (expiringWithin: number) => {
      const response = await keeper.get('/api/stock').query({ expiringWithin }).expect(200);
      return (response.body as { rows: unknown[] }).rows.length;
    };
    expect([await rows(9), await rows(10)]).toEqual([0, 1]);
  });

  it('dữ liệu sai bị từ chối với mã lỗi đúng', async () => {
    const { warehouseId, productId, lotId } = await createStock(3);
    const line = { lotId, quantity: 1 };
    const badIssues = [
      { warehouseId, lines: [] },
      { warehouseId, lines: [{ lotId, quantity: 0 }] },
      { warehouseId, lines: [{ lotId, quantity: 1.5 }] },
      { warehouseId, lines: [{ lotId, quantity: '1' }] },
      { warehouseId, lines: [line, line] },
      { warehouseId, lines: [line], createdBy: 'nguoi-khac' },
    ];
    for (const body of badIssues) await post(keeper, '/api/issues', body).expect(400);
    await keeper
      .post('/api/issues')
      .send({ warehouseId, lines: [line] })
      .expect(400);

    await post(keeper, '/api/issues', { warehouseId: randomUUID(), lines: [line] }).expect(404);
    const unknownLot = [{ lotId: randomUUID(), quantity: 1 }];
    await post(keeper, '/api/issues', { warehouseId, lines: unknownLot }).expect(404);

    const lot = (body: object) => keeper.post('/api/lots').send({ productId, ...body });
    await lot({ lotCode: 'B', expiresOn: '2027-02-30' }).expect(400);
    const duplicate = await lot({ lotCode: 'a-01' }).expect(409);
    expect(duplicate.body).toMatchObject({ code: 'DUPLICATE' });

    const wrongRange = { from: '2027-02-01', to: '2027-01-01' };
    await manager.get('/api/reports/stock-flow').query(wrongRange).expect(400);
  });
});
