import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createUserPlugin } from './index.js';
import type { UserStore } from './store.js';
import { hashPassword } from './token.js';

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

async function buildApp(store: UserStore) {
  const app = Fastify();
  await app.register(createUserPlugin(store));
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
});
