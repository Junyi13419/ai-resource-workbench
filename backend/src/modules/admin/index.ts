import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { createPgAdminStore, VALID_STATUSES, type AdminStore } from './store.js';
import { runCollectTask } from '../collection/collector.js';

/**
 * 后台管理模块（W6 后台）
 * 鉴权（一期简化）：请求头 X-Admin-Token 与配置 adminToken 比对（timingSafeEqual），
 * 未配置 adminToken 时后台接口整体不可用（503），避免裸奔。
 * 路由：
 * - GET    /api/v1/admin/resources        资源列表（默认审核队列 pending_review，status=all 看全量）
 * - POST   /api/v1/admin/resources/:id/approve   审核通过（pending_review → published）
 * - POST   /api/v1/admin/resources/:id/reject    审核驳回（→ rejected，带原因）
 * - POST   /api/v1/admin/resources/:id/online    上架（offline/rejected → published）
 * - POST   /api/v1/admin/resources/:id/offline   下架（published → offline）
 * - GET    /api/v1/admin/platforms/:id         平台信息
 * - POST   /api/v1/admin/platforms/:id/enable   平台启用
 * - POST   /api/v1/admin/platforms/:id/disable  平台停用
 * - GET    /api/v1/admin/collect/tasks         采集任务列表
 * - POST   /api/v1/admin/collect/tasks/:id/run 手动触发采集（复用采集器）
 * - GET    /api/v1/admin/redirect/audit        导流审计列表
 * 工厂模式：createAdminPlugin 支持注入 Store，便于路由层单测（FakeStore）。
 */
export function createAdminPlugin(store: AdminStore, adminToken: string) {
  return async function admin(app: FastifyInstance): Promise<void> {
    /** 鉴权：adminToken 未配置则整体 503；配置则 timingSafeEqual 比对请求头 */
    const guard = (req: { headers: Record<string, unknown> }, reply: { code: (c: number) => { send: (b: unknown) => unknown } }) => {
      if (!adminToken) {
        reply.code(503).send({ error: '后台未配置 ADMIN_TOKEN，管理接口不可用' });
        return false;
      }
      const provided = req.headers['x-admin-token'];
      const value = Array.isArray(provided) ? provided[0] : String(provided ?? '');
      const a = Buffer.from(value);
      const b = Buffer.from(adminToken);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        reply.code(401).send({ error: '管理令牌无效' });
        return false;
      }
      return true;
    };

    /** 资源列表：GET /api/v1/admin/resources?status=&page=&pageSize= */
    app.get<{ Querystring: { status?: string; page?: string; pageSize?: string } }>(
      '/api/v1/admin/resources',
      async (req, reply) => {
        if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
        const status = req.query.status ?? 'pending_review';
        if (!VALID_STATUSES.includes(status)) {
          return reply.code(400).send({ error: 'status 取值非法' });
        }
        const result = await store.listResources({
          status,
          page: Math.max(Number(req.query.page ?? 1) || 1, 1),
          pageSize: Math.min(Math.max(Number(req.query.pageSize ?? 20) || 20, 1), 50),
        });
        return result;
      },
    );

    /** 审核通过：POST /api/v1/admin/resources/:id/approve */
    app.post<{ Params: { id: string } }>('/api/v1/admin/resources/:id/approve', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '资源 id 非法' });
      const result = await store.approveResource(id);
      if (!result.ok) return reply.code(409).send({ error: '资源非待审核状态或不存在，审核流转失败' });
      return result;
    });

    /** 审核驳回：POST /api/v1/admin/resources/:id/reject { reason? } */
    app.post<{ Params: { id: string }; Body: { reason?: string } }>(
      '/api/v1/admin/resources/:id/reject',
      async (req, reply) => {
        if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '资源 id 非法' });
        const reason = String(req.body?.reason ?? '').slice(0, 255);
        const result = await store.rejectResource(id, reason);
        if (!result.ok) return reply.code(409).send({ error: '资源非待审核状态或不存在，审核流转失败' });
        return result;
      },
    );

    /** 上架：POST /api/v1/admin/resources/:id/online */
    app.post<{ Params: { id: string } }>('/api/v1/admin/resources/:id/online', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '资源 id 非法' });
      const result = await store.setResourceOnline(id);
      if (!result.ok) return reply.code(409).send({ error: '资源非下架/驳回状态，上架失败' });
      return result;
    });

    /** 下架：POST /api/v1/admin/resources/:id/offline */
    app.post<{ Params: { id: string } }>('/api/v1/admin/resources/:id/offline', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '资源 id 非法' });
      const result = await store.setResourceOffline(id);
      if (!result.ok) return reply.code(409).send({ error: '资源非已发布状态，下架失败' });
      return result;
    });

    /** 全量平台列表：GET /api/v1/admin/platforms（含禁用，后台管理用） */
    app.get('/api/v1/admin/platforms', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const platforms = await store.listAllPlatforms();
      return { platforms };
    });

    /** 平台信息：GET /api/v1/admin/platforms/:id */
    app.get<{ Params: { id: string } }>('/api/v1/admin/platforms/:id', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '平台 id 非法' });
      const platform = await store.getPlatform(id);
      if (!platform) return reply.code(404).send({ error: '平台不存在' });
      return { platform };
    });

    /** 平台启用：POST /api/v1/admin/platforms/:id/enable */
    app.post<{ Params: { id: string } }>('/api/v1/admin/platforms/:id/enable', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '平台 id 非法' });
      const result = await store.setPlatformEnabled(id, true);
      if (!result.ok) return reply.code(404).send({ error: '平台不存在' });
      return result;
    });

    /** 平台停用：POST /api/v1/admin/platforms/:id/disable */
    app.post<{ Params: { id: string } }>('/api/v1/admin/platforms/:id/disable', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '平台 id 非法' });
      const result = await store.setPlatformEnabled(id, false);
      if (!result.ok) return reply.code(404).send({ error: '平台不存在' });
      return result;
    });

    /** 采集任务列表：GET /api/v1/admin/collect/tasks?limit=50 */
    app.get<{ Querystring: { limit?: string } }>('/api/v1/admin/collect/tasks', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const tasks = await store.listCollectTasks(Math.min(Math.max(Number(req.query.limit ?? 50) || 50, 1), 100));
      return { tasks };
    });

    /** 手动触发采集：POST /api/v1/admin/collect/tasks/:id/run */
    app.post<{ Params: { id: string } }>('/api/v1/admin/collect/tasks/:id/run', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '任务 id 非法' });
      try {
        const summary = await runCollectTask(id, app.log);
        return { summary };
      } catch (err) {
        return reply.code(500).send({ error: `采集执行失败：${(err as Error).message}` });
      }
    });

    /** 导流审计：GET /api/v1/admin/redirect/audit?limit=50 */
    app.get<{ Querystring: { limit?: string } }>('/api/v1/admin/redirect/audit', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const items = await store.listRedirectAudit(Math.min(Math.max(Number(req.query.limit ?? 50) || 50, 1), 100));
      return { items };
    });
  };
}

/** 默认入口：PG Store 注入（生产注册） */
export default function admin(app: FastifyInstance, ctx: { adminToken: string }): Promise<void> {
  return createAdminPlugin(createPgAdminStore(), ctx.adminToken)(app);
}
