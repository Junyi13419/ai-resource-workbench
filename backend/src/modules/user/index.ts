import type { FastifyInstance } from 'fastify';
import { loadConfig } from '../../config/index.js';
import { createAuthToken, verifyAuthToken, hashPassword, verifyPassword, type AuthTokenPayload } from './token.js';
import { createPgUserStore, type UserStore } from './store.js';

/**
 * 用户模块（W4 用户转化）
 * 路由：
 * - POST /api/v1/auth/register  注册（用户名唯一，scrypt 密码哈希）
 * - POST /api/v1/auth/login     登录（校验密码，签发访问令牌）
 * - GET  /api/v1/auth/me        当前用户（Bearer 令牌鉴权）
 * 工厂模式：createUserPlugin 支持注入 Store，便于路由层单测（FakeStore）。
 */

/** 从请求头解析 Bearer 令牌并验签，成功返回 payload，失败返回 null */
function extractAuth(req: { headers: Record<string, unknown> }, secret: string): AuthTokenPayload | null {
  const raw = req.headers.authorization;
  if (typeof raw !== 'string' || !raw.startsWith('Bearer ')) return null;
  try {
    return verifyAuthToken(raw.slice('Bearer '.length), secret);
  } catch {
    return null;
  }
}

export function createUserPlugin(store: UserStore) {
  return async function user(app: FastifyInstance): Promise<void> {
    const cfg = loadConfig();
    const authSecret = cfg.redirect.secret;
    const tokenTtlSec = 7 * 24 * 3600;

    /** 注册：POST /api/v1/auth/register { username, password, email? } */
    app.post<{ Body: { username?: string; password?: string; email?: string } }>(
      '/api/v1/auth/register',
      async (req, reply) => {
        const { username, password, email } = req.body ?? {};
        if (!username || typeof username !== 'string' || username.trim().length < 3 || username.length > 32) {
          return reply.code(400).send({ error: '用户名必填，长度 3-32' });
        }
        if (!password || typeof password !== 'string' || password.length < 6) {
          return reply.code(400).send({ error: '密码必填，长度至少 6' });
        }

        const existing = await store.findByUsername(username.trim());
        if (existing) {
          return reply.code(409).send({ error: '用户名已被占用' });
        }

        const user = await store.createUser({
          username: username.trim(),
          email: email ?? null,
          passwordHash: hashPassword(password),
        });
        if (!user) {
          return reply.code(409).send({ error: '用户名已被占用' });
        }

        const exp = Math.floor(Date.now() / 1000) + tokenTtlSec;
        const token = createAuthToken({ userId: Number(user.id), username: user.username, exp }, authSecret);
        return { token, user: { userId: Number(user.id), username: user.username } };
      },
    );

    /** 登录：POST /api/v1/auth/login { username, password } */
    app.post<{ Body: { username?: string; password?: string } }>(
      '/api/v1/auth/login',
      async (req, reply) => {
        const { username, password } = req.body ?? {};
        if (!username || !password) {
          return reply.code(400).send({ error: '用户名与密码必填' });
        }

        const user = await store.findByUsername(String(username).trim());
        if (!user || !user.password_hash || !verifyPassword(String(password), user.password_hash)) {
          return reply.code(401).send({ error: '用户名或密码错误' });
        }

        const exp = Math.floor(Date.now() / 1000) + tokenTtlSec;
        const token = createAuthToken({ userId: Number(user.id), username: user.username, exp }, authSecret);
        return { token, user: { userId: Number(user.id), username: user.username } };
      },
    );

    /** 当前用户：GET /api/v1/auth/me（Bearer 鉴权） */
    app.get('/api/v1/auth/me', async (req, reply) => {
      const payload = extractAuth(req as { headers: Record<string, unknown> }, authSecret);
      if (!payload) {
        return reply.code(401).send({ error: '未登录或令牌无效' });
      }
      const user = await store.findById(payload.userId);
      if (!user) {
        return reply.code(401).send({ error: '用户不存在' });
      }
      return { user: { userId: Number(user.id), username: user.username } };
    });
  };
}

/** 默认入口：PG Store 注入（生产注册） */
export default function user(app: FastifyInstance): Promise<void> {
  return createUserPlugin(createPgUserStore())(app);
}
