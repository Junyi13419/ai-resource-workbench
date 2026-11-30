import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createUserPlugin } from './index.js';
import type { UserStore } from './store.js';
import type { UserConversionStore } from './conversion.js';
import { hashPassword, createAuthToken } from './token.js';

const SECRET = 'user-route-secret';

/** FakeStore：内存用户表，验证注册/登录/鉴权路由（id 为 string，对齐 PG BIGSERIAL 返回） */
function createFakeStore() {
  const users = new Map<string, { id: string; username: string; email: string | null; password_hash: string; role: string }>();
  let nextId = 1;
  const store: UserStore = {
    async findByUsername(username) {
      return users.get(username) ?? null;
    },
    async findById(id) {
      for (const u of users.values()) if (Number(u.id) === id) return u;
      return null;
    },
    async createUser({ username, email, passwordHash }) {
      if (users.has(username)) return null;
      const user = { id: String(nextId++), username, email: email ?? null, password_hash: passwordHash, role: 'user' };
      users.set(username, user);
      return user;
    },
  };
  return { store, users };
}

/** FakeConversionStore：内存转化状态（领取/收藏/订阅），验证路由与幂等 */
function createFakeConversion() {
  const claims = new Map<number, number>(); // resourceId -> userId
  const resources = new Set<number>(); // 存在的资源（模拟 resource 表，999 等不存在）
  for (let i = 1; i <= 10; i++) resources.add(i);
  const favorites = new Map<number, Set<number>>(); // resourceId -> userSet
  const subscriptions = new Map<string, { id: number; userId: number; plan: string }>();
  let subNextId = 1;
  const store: UserConversionStore = {
    async claimResource(userId, resourceId) {
      if (!resources.has(resourceId)) return { ok: false, alreadyClaimed: false };
      if (claims.get(resourceId) === userId) return { ok: true, alreadyClaimed: true };
      claims.set(resourceId, userId);
      return { ok: true, alreadyClaimed: false };
    },
    async listClaims(userId) {
      const items: Array<{
        id: string;
        platform_id: string;
        platform_name: string;
        title: string;
        claim_method: string;
        claim_status: string;
        claim_at: Date;
        deadline_at: null;
      }> = [];
      for (const [rid, uid] of claims.entries()) {
        if (uid === userId) items.push({ id: String(rid), platform_id: '1', platform_name: 'P', title: `资源${rid}`, claim_method: 'free', claim_status: 'claimed', claim_at: new Date(), deadline_at: null });
      }
      return { items, total: items.length };
    },
    async addFavorite(userId, resourceId) {
      const set = favorites.get(resourceId) ?? new Set<number>();
      if (set.has(userId)) return false;
      set.add(userId);
      favorites.set(resourceId, set);
      return true;
    },
    async removeFavorite(userId, resourceId) {
      return favorites.get(resourceId)?.delete(userId) ?? false;
    },
    async listFavorites() {
      return [];
    },
    async addSubscription(userId, target) {
      const key = `${userId}:${target}`;
      if (subscriptions.has(key)) return null;
      const sub = { id: subNextId++, userId, plan: target };
      subscriptions.set(key, sub);
      return { id: String(sub.id), user_id: String(userId), plan: sub.plan, status: 'active', created_at: new Date() } as never;
    },
    async listSubscriptions(userId) {
      return [...subscriptions.entries()]
        .filter(([k]) => k.startsWith(`${userId}:`))
        .map(([, v]) => ({ id: String(v.id), user_id: String(v.userId), plan: v.plan, status: 'active', created_at: new Date() }) as never);
    },
    async removeSubscription(userId, subscriptionId) {
      const key = [...subscriptions.keys()].find(
        (k) => k.startsWith(`${userId}:`) && subscriptions.get(k)!.id === subscriptionId,
      );
      if (!key) return false;
      subscriptions.delete(key);
      return true;
    },
  };
  return { store };
}

async function buildApp(store: UserStore, conversion: UserConversionStore = createFakeConversion().store) {
  const app = Fastify();
  await app.register(createUserPlugin(store, conversion));
  await app.ready();
  return app;
}

describe('用户路由（W4 用户转化）', () => {
  beforeEach(() => {
    process.env.REDIRECT_SECRET = SECRET;
  });
  afterEach(() => {
    delete process.env.REDIRECT_SECRET;
  });

  it('POST /auth/register 合法注册返回令牌与用户', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'newuser', password: 'pass1234', email: 'n@example.com' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(body.user.username).toBe('newuser');
    expect(body.user.userId).toBeGreaterThan(0);
  });

  it('POST /auth/register 用户名过短返回 400', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'ab', password: 'pass1234' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('POST /auth/register 密码过短返回 400', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'validname', password: '123' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('POST /auth/register 用户名重复返回 409', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const first = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'dupuser', password: 'pass1234' },
    });
    expect(first.statusCode).toBe(200);

    const second = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'dupuser', password: 'pass1234' },
    });
    expect(second.statusCode).toBe(409);
  });

  it('POST /auth/login 正确密码登录成功', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);
    await store.createUser({ username: 'loginuser', email: null, passwordHash: hashPassword('rightpass') });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'loginuser', password: 'rightpass' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().token).toBeTruthy();
    expect(res.json().user.username).toBe('loginuser');
  });

  it('POST /auth/login 错误密码返回 401', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);
    await store.createUser({ username: 'loginuser', email: null, passwordHash: hashPassword('rightpass') });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'loginuser', password: 'wrongpass' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('POST /auth/login 不存在用户返回 401', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'nobody', password: 'whatever1' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('GET /auth/me 无令牌返回 401', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/auth/me' });
    expect(res.statusCode).toBe(401);
  });

  it('GET /auth/me 有效令牌返回当前用户', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);
    const reg = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'meuser', password: 'pass1234' },
    });
    const token = reg.json().token;

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.username).toBe('meuser');
  });

  it('GET /auth/me 非法令牌返回 401', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: 'Bearer bad.token' },
    });
    expect(res.statusCode).toBe(401);
  });

  // ---------------- W5 领取 / 收藏 / 订阅 ----------------

  /** 注册一个用户并返回令牌（供转化用例复用） */
  async function registerAndGetToken(app: Awaited<ReturnType<typeof buildApp>>, username = 'convuser') {
    const reg = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username, password: 'pass1234' },
    });
    return reg.json().token as string;
  }

  it('POST /resources/:id/claim 领取需登录，未登录 401', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);
    const res = await app.inject({ method: 'POST', url: '/api/v1/resources/1/claim' });
    expect(res.statusCode).toBe(401);
  });

  it('POST /resources/:id/claim 登录后领取成功且幂等（拍板 A-1）', async () => {
    const { store } = createFakeStore();
    const { store: conv } = createFakeConversion();
    const app = await buildApp(store, conv);
    const token = await registerAndGetToken(app);
    const headers = { authorization: `Bearer ${token}` };

    const first = await app.inject({ method: 'POST', url: '/api/v1/resources/1/claim', headers });
    expect(first.statusCode).toBe(200);
    expect(first.json().alreadyClaimed).toBe(false);

    const second = await app.inject({ method: 'POST', url: '/api/v1/resources/1/claim', headers });
    expect(second.statusCode).toBe(200);
    expect(second.json().alreadyClaimed).toBe(true);
  });

  it('POST /resources/:id/claim 资源不存在返回 404', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);
    const token = await registerAndGetToken(app);
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/resources/999/claim',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(404);
  });

  it('GET /claims 返回我的领取记录', async () => {
    const { store } = createFakeStore();
    const { store: conv } = createFakeConversion();
    const app = await buildApp(store, conv);
    const token = await registerAndGetToken(app);
    await app.inject({ method: 'POST', url: '/api/v1/resources/5/claim', headers: { authorization: `Bearer ${token}` } });

    const res = await app.inject({ method: 'GET', url: '/api/v1/claims', headers: { authorization: `Bearer ${token}` } });
    expect(res.statusCode).toBe(200);
    expect(res.json().total).toBe(1);
  });

  it('收藏与取消收藏（幂等）', async () => {
    const { store } = createFakeStore();
    const { store: conv } = createFakeConversion();
    const app = await buildApp(store, conv);
    const token = await registerAndGetToken(app);
    const headers = { authorization: `Bearer ${token}` };

    const add = await app.inject({ method: 'POST', url: '/api/v1/resources/2/favorite', headers });
    expect(add.statusCode).toBe(200);
    expect(add.json().added).toBe(true);

    const addAgain = await app.inject({ method: 'POST', url: '/api/v1/resources/2/favorite', headers });
    expect(addAgain.json().added).toBe(false);

    const del = await app.inject({ method: 'DELETE', url: '/api/v1/resources/2/favorite', headers });
    expect(del.statusCode).toBe(200);
    expect(del.json().removed).toBe(true);
  });

  it('订阅创建需合法 target，非法格式 400', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);
    const token = await registerAndGetToken(app);

    const bad = await app.inject({
      method: 'POST',
      url: '/api/v1/subscriptions',
      headers: { authorization: `Bearer ${token}` },
      payload: { target: 'bad-target' },
    });
    expect(bad.statusCode).toBe(400);
  });

  it('订阅创建成功且重复订阅幂等', async () => {
    const { store } = createFakeStore();
    const { store: conv } = createFakeConversion();
    const app = await buildApp(store, conv);
    const token = await registerAndGetToken(app);
    const headers = { authorization: `Bearer ${token}` };

    const first = await app.inject({
      method: 'POST',
      url: '/api/v1/subscriptions',
      headers,
      payload: { target: 'platform:deepseek' },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().duplicated).toBe(false);

    const again = await app.inject({
      method: 'POST',
      url: '/api/v1/subscriptions',
      headers,
      payload: { target: 'platform:deepseek' },
    });
    expect(again.statusCode).toBe(200);
    expect(again.json().duplicated).toBe(true);

    const list = await app.inject({ method: 'GET', url: '/api/v1/subscriptions', headers });
    expect(list.json().items).toHaveLength(1);

    const subId = first.json().subscription.id;
    const del = await app.inject({ method: 'DELETE', url: `/api/v1/subscriptions/${subId}`, headers });
    expect(del.json().removed).toBe(true);
  });
});
