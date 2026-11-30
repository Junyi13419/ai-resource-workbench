import type { FastifyInstance } from 'fastify';
import { loadConfig } from '../../config/index.js';
import { verifyAuthToken } from '../user/token.js';
import { createRedirectToken, verifyRedirectToken } from './token.js';
import { createPgRedirectStore, type RedirectStore } from './store.js';

/**
 * 导流模块（W4 导流中间层）
 * 路由：
 * - POST /api/v1/redirect/tokens   签发导流 Token（目标地址必须与平台同域，防开放重定向）
 * - GET  /api/v1/redirect/:token   验签 + 日额度校验（拍板 A-5：20 次/日）+ 审计落账 + 302 跳转
 * - GET  /api/v1/redirect/audit    审计列表（后台/运营排查）
 */
export function createRedirectPlugin(store: RedirectStore) {
  return async function redirect(app: FastifyInstance): Promise<void> {
    const cfg = loadConfig().redirect;

    /** 同域校验：目标 URL 的 origin 必须等于平台 base_url 的 origin */
    function isSameOrigin(platformBaseUrl: string | null, targetUrl: string): boolean {
      if (!platformBaseUrl) return false;
      try {
        return new URL(targetUrl).origin === new URL(platformBaseUrl).origin;
      } catch {
        return false;
      }
    }

    /** 签发：POST /api/v1/redirect/tokens { platformId, targetUrl } */
    app.post<{ Body: { platformId?: number; targetUrl?: string } }>(
      '/api/v1/redirect/tokens',
      async (req, reply) => {
        const { platformId, targetUrl } = req.body ?? {};
        if (platformId === undefined || !Number.isInteger(platformId) || platformId <= 0) {
          return reply.code(400).send({ error: 'platformId 必填且为正整数' });
        }
        if (!targetUrl || typeof targetUrl !== 'string' || !/^https?:\/\//.test(targetUrl)) {
          return reply.code(400).send({ error: 'targetUrl 必须为 http(s) 地址' });
        }

        const platform = await store.getPlatform(platformId);
        if (!platform) {
          return reply.code(404).send({ error: '平台不存在' });
        }
        if (!platform.enabled) {
          return reply.code(403).send({ error: '平台已停用' });
        }
        // 防开放重定向：目标地址必须与平台主站同域
        if (!isSameOrigin(platform.base_url, targetUrl)) {
          return reply.code(400).send({ error: '目标地址与平台主站不同域，拒绝签发' });
        }

        const exp = Math.floor(Date.now() / 1000) + cfg.tokenTtlDays * 24 * 3600;
        const token = createRedirectToken({ platformId, targetUrl, exp }, cfg.secret);
        return { token, expiresInDays: cfg.tokenTtlDays, targetUrl };
      },
    );

    /** 额度查询：GET /api/v1/redirect/quota
     * 登录用户按 user_id 维度统计，免登录按 client_ip（拍板 A-5）。
     * 静态路径需注册在 /:token 动态路由之前。 */
    app.get('/api/v1/redirect/quota', async (req, reply) => {
      const since = new Date(new Date().setHours(0, 0, 0, 0));
      const auth = req.headers.authorization;
      let userId: number | null = null;

      if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
        try {
          userId = verifyAuthToken(auth.slice('Bearer '.length), cfg.secret).userId;
        } catch {
          // 令牌无效时按免登录维度统计
        }
      }

      const used = await store.countTodayRedirects(
        { userId, clientIp: req.ip ?? '' },
        since,
      );
      return {
        dailyLimit: cfg.dailyLimit,
        used,
        remaining: Math.max(cfg.dailyLimit - used, 0),
        dimension: userId !== null ? 'user' : 'ip',
        resetAt: since.toISOString(),
      };
    });

    /** 跳转：GET /api/v1/redirect/:token（验签 → 额度 → 审计 → 302）
     * 注意：maxParamLength 为服务级选项（Fastify 构造时设置，见 server.ts），
     * base64url 载荷 + HMAC 签名整体可能超过默认 100。 */
    app.get<{ Params: { token: string } }>('/api/v1/redirect/:token', async (req, reply) => {
      const token = req.params.token;
      let payload;
      try {
        payload = verifyRedirectToken(token, cfg.secret);
      } catch (err) {
        return reply.code(400).send({ error: `导流 Token 校验失败：${(err as Error).message}` });
      }

      // 日额度：登录用户按 user_id 计，免登录按 client_ip 计（拍板 A-5）
      const clientIp = req.ip ?? '';
      let userId: number | null = null;
      const auth = req.headers.authorization;
      if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
        try {
          userId = verifyAuthToken(auth.slice('Bearer '.length), cfg.secret).userId;
        } catch {
          // 令牌无效时按免登录维度统计
        }
      }
      const since = new Date(new Date().setHours(0, 0, 0, 0));
      const used = await store.countTodayRedirects({ userId, clientIp }, since);
      if (used >= cfg.dailyLimit) {
        await store.writeAudit({
          token,
          userId,
          clientIp,
          targetUrl: payload.targetUrl,
          platformId: payload.platformId,
          status: 'failed',
        });
        return reply.code(429).send({ error: `当日导流额度已用尽（${cfg.dailyLimit} 次/日），请明日再来` });
      }

      await store.writeAudit({
        token,
        userId,
        clientIp,
        targetUrl: payload.targetUrl,
        platformId: payload.platformId,
        status: 'success',
      });
      return reply.redirect(payload.targetUrl, 302);
    });

    /** 审计列表：GET /api/v1/redirect/audit?limit= */
    app.get<{ Querystring: { limit?: string } }>('/api/v1/redirect/audit', async (req) => {
      const rows = await store.listAudits(Number(req.query.limit ?? 20));
      return { audits: rows };
    });
  };
}

/** 默认入口：PG Store 注入（生产注册） */
export default function redirect(app: FastifyInstance): Promise<void> {
  return createRedirectPlugin(createPgRedirectStore())(app);
}
