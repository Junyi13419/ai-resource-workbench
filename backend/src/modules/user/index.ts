import type { FastifyInstance } from 'fastify';
import { loadConfig } from '../../config/index.js';
import { createAuthToken, verifyAuthToken, hashPassword, verifyPassword, type AuthTokenPayload } from './token.js';
import { createPgUserStore, type UserStore } from './store.js';
import {
  createPgUserConversionStore,
  isValidSubscriptionTarget,
  type UserConversionStore,
} from './conversion.js';

/**
 * 用户模块（W4 用户转化 + W5 领取/收藏/订阅）
 * 路由：
 * - POST /api/v1/auth/register  注册（用户名唯一，scrypt 密码哈希）
 * - POST /api/v1/auth/login     登录（校验密码，签发访问令牌）
 * - GET  /api/v1/auth/me        当前用户（Bearer 令牌鉴权）
 * - POST /api/v1/resources/:id/claim          一键领取（幂等，拍板 A-1）
 * - GET  /api/v1/claims                       我的领取记录
 * - POST /api/v1/resources/:id/favorite       收藏
 * - DELETE /api/v1/resources/:id/favorite     取消收藏
 * - GET  /api/v1/favorites                    我的收藏
 * - POST /api/v1/subscriptions                创建订阅（platform:x / tag:x）
 * - GET  /api/v1/subscriptions                我的订阅
 * - DELETE /api/v1/subscriptions/:id          取消订阅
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

export function createUserPlugin(store: UserStore, conversion: UserConversionStore) {
  return async function user(app: FastifyInstance): Promise<void> {
    const cfg = loadConfig();
    const authSecret = cfg.redirect.secret;
    const tokenTtlSec = 7 * 24 * 3600;

    /** 鉴权前置：取登录用户 id，未登录返回 null */
    function authUserId(req: { headers: Record<string, unknown> }): number | null {
      const payload = extractAuth(req, authSecret);
      return payload ? payload.userId : null;
    }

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

    // ---------------------------------------------------------------------
    // W5 领取 / 收藏 / 订阅（全部需登录，拍板 A-1/A-5）
    // ---------------------------------------------------------------------

    /** 一键领取：POST /api/v1/resources/:id/claim（幂等） */
    app.post<{ Params: { id: string } }>('/api/v1/resources/:id/claim', async (req, reply) => {
      const userId = authUserId(req as { headers: Record<string, unknown> });
      if (userId === null) return reply.code(401).send({ error: '未登录或令牌无效' });

      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.code(400).send({ error: '资源 id 非法' });
      }
      const result = await conversion.claimResource(userId, id);
      if (!result.ok) {
        return reply.code(404).send({ error: '资源不存在' });
      }
      return { ok: true, alreadyClaimed: result.alreadyClaimed, resourceId: id };
    });

    /** 我的领取记录：GET /api/v1/claims?page=&pageSize= */
    app.get<{ Querystring: { page?: string; pageSize?: string } }>('/api/v1/claims', async (req, reply) => {
      const userId = authUserId(req as { headers: Record<string, unknown> });
      if (userId === null) return reply.code(401).send({ error: '未登录或令牌无效' });
      const result = await conversion.listClaims(userId, Number(req.query.page ?? 1), Number(req.query.pageSize ?? 20));
      return result;
    });

    /** 收藏：POST /api/v1/resources/:id/favorite */
    app.post<{ Params: { id: string } }>('/api/v1/resources/:id/favorite', async (req, reply) => {
      const userId = authUserId(req as { headers: Record<string, unknown> });
      if (userId === null) return reply.code(401).send({ error: '未登录或令牌无效' });
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '资源 id 非法' });
      const added = await conversion.addFavorite(userId, id);
      return { ok: true, favorited: true, added };
    });

    /** 取消收藏：DELETE /api/v1/resources/:id/favorite */
    app.delete<{ Params: { id: string } }>('/api/v1/resources/:id/favorite', async (req, reply) => {
      const userId = authUserId(req as { headers: Record<string, unknown> });
      if (userId === null) return reply.code(401).send({ error: '未登录或令牌无效' });
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '资源 id 非法' });
      const removed = await conversion.removeFavorite(userId, id);
      return { ok: true, favorited: false, removed };
    });

    /** 我的收藏：GET /api/v1/favorites */
    app.get('/api/v1/favorites', async (req, reply) => {
      const userId = authUserId(req as { headers: Record<string, unknown> });
      if (userId === null) return reply.code(401).send({ error: '未登录或令牌无效' });
      const items = await conversion.listFavorites(userId);
      return { items };
    });

    /** 创建订阅：POST /api/v1/subscriptions { target: platform:x | tag:x } */
    app.post<{ Body: { target?: string } }>('/api/v1/subscriptions', async (req, reply) => {
      const userId = authUserId(req as { headers: Record<string, unknown> });
      if (userId === null) return reply.code(401).send({ error: '未登录或令牌无效' });
      const target = req.body?.target?.trim();
      if (!target || !isValidSubscriptionTarget(target)) {
        return reply.code(400).send({ error: 'target 需为 platform:名称 或 tag:标签 格式' });
      }
      const sub = await conversion.addSubscription(userId, target);
      if (!sub) {
        return { ok: true, duplicated: true, subscription: null };
      }
      return { ok: true, duplicated: false, subscription: sub };
    });

    /** 我的订阅：GET /api/v1/subscriptions */
    app.get('/api/v1/subscriptions', async (req, reply) => {
      const userId = authUserId(req as { headers: Record<string, unknown> });
      if (userId === null) return reply.code(401).send({ error: '未登录或令牌无效' });
      const items = await conversion.listSubscriptions(userId);
      return { items };
    });

    /** 取消订阅：DELETE /api/v1/subscriptions/:id */
    app.delete<{ Params: { id: string } }>('/api/v1/subscriptions/:id', async (req, reply) => {
      const userId = authUserId(req as { headers: Record<string, unknown> });
      if (userId === null) return reply.code(401).send({ error: '未登录或令牌无效' });
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '订阅 id 非法' });
      const removed = await conversion.removeSubscription(userId, id);
      return { ok: true, removed };
    });
  };
}

/** 默认入口：PG Store 注入（生产注册） */
export default function user(app: FastifyInstance): Promise<void> {
  return createUserPlugin(createPgUserStore(), createPgUserConversionStore())(app);
}
