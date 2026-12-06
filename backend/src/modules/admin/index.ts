import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { createPgAdminStore, VALID_STATUSES, VALID_SOFTWARE_STATUSES, type AdminStore } from './store.js';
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
 * - GET    /api/v1/admin/softwares             软件列表（软件大全管理，默认全量，status/keyword/分页）
 * - POST   /api/v1/admin/softwares             新建软件（默认 pending_review）
 * - PUT    /api/v1/admin/softwares/:id         更新软件
 * - DELETE /api/v1/admin/softwares/:id         软删软件
 * - POST   /api/v1/admin/softwares/:id/review  审核/上下架（approve/reject/online/offline）
 * - GET    /api/v1/admin/softwares/outlink/audit  软件跳转审计列表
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

    /** 软件列表：GET /api/v1/admin/softwares?status=&keyword=&page=&pageSize=（默认全量视图） */
    app.get<{ Querystring: { status?: string; keyword?: string; page?: string; pageSize?: string } }>(
      '/api/v1/admin/softwares',
      async (req, reply) => {
        if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
        const status = req.query.status ?? 'all';
        if (!VALID_SOFTWARE_STATUSES.includes(status)) {
          return reply.code(400).send({ error: 'status 取值非法' });
        }
        const result = await store.listSoftwaresAdmin({
          status,
          keyword: req.query.keyword,
          page: Math.max(Number(req.query.page ?? 1) || 1, 1),
          pageSize: Math.min(Math.max(Number(req.query.pageSize ?? 20) || 20, 1), 50),
        });
        return result;
      },
    );

    /** 软件跳转审计：GET /api/v1/admin/softwares/outlink/audit?limit=50（静态路径，先于 /:id 注册） */
    app.get<{ Querystring: { limit?: string } }>('/api/v1/admin/softwares/outlink/audit', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const items = await store.listSoftwareOutlinkAudit(Math.min(Math.max(Number(req.query.limit ?? 50) || 50, 1), 100));
      return { items };
    });

    /** 新建软件：POST /api/v1/admin/softwares（默认 pending_review 进入审核流） */
    app.post<{ Body: Record<string, unknown> }>('/api/v1/admin/softwares', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const body = req.body ?? {};
      const name = String(body.name ?? '').trim();
      const category = String(body.category ?? '').trim();
      const description = String(body.description ?? '').trim();
      const license = String(body.license ?? '').trim();
      const officialUrl = String(body.official_url ?? '').trim();

      if (!name || name.length > 128) return reply.code(400).send({ error: 'name 必填且不超过 128 字符' });
      if (!category || category.length > 64) return reply.code(400).send({ error: 'category 必填且不超过 64 字符' });
      if (!description || description.length > 2000) return reply.code(400).send({ error: 'description 必填且不超过 2000 字符' });
      const licenses = ['free', 'freemium', 'paid', 'open_source', 'subscription'];
      if (!licenses.includes(license)) {
        return reply.code(400).send({ error: 'license 仅支持 free/freemium/paid/open_source/subscription' });
      }
      if (!officialUrl || !/^https?:\/\//.test(officialUrl)) {
        return reply.code(400).send({ error: 'official_url 必须为 http(s) 地址' });
      }
      for (const opt of ['alias', 'price_desc', 'icon_url']) {
        if (body[opt] !== undefined && String(body[opt]).length > 255) {
          return reply.code(400).send({ error: `${opt} 不超过 255 字符` });
        }
      }
      for (const arr of ['platforms', 'tags']) {
        if (body[arr] !== undefined && (!Array.isArray(body[arr]) || body[arr].some((v) => typeof v !== 'string'))) {
          return reply.code(400).send({ error: `${arr} 必须为字符串数组` });
        }
      }
      if (body.source !== undefined && !['manual', 'collector', 'submitted'].includes(String(body.source))) {
        return reply.code(400).send({ error: 'source 仅支持 manual/collector/submitted' });
      }

      const result = await store.createSoftware({
        name,
        // null 字段保持 null，避免被 String() 转成字符串 "null"
        alias: body.alias == null ? null : String(body.alias),
        category,
        description,
        platforms: (body.platforms as string[] | undefined) ?? [],
        license,
        price_desc: body.price_desc == null ? null : String(body.price_desc),
        official_url: officialUrl,
        icon_url: body.icon_url == null ? null : String(body.icon_url),
        tags: (body.tags as string[] | undefined) ?? [],
        source: body.source === undefined ? 'manual' : String(body.source),
      });
      if (!result.ok) {
        const errMap: Record<string, { code: number; msg: string }> = {
          duplicate_name: { code: 409, msg: '软件名称已存在，拒绝重复收录' },
          invalid_category: { code: 400, msg: '品类不存在' },
          invalid_url: { code: 400, msg: 'official_url 域名非法，拒绝入库' },
        };
        return reply.code(errMap[result.error].code).send({ error: errMap[result.error].msg });
      }
      return { software: result.software };
    });

    /** 更新软件：PUT /api/v1/admin/softwares/:id（仅更新提供字段，审核状态不变） */
    app.put<{ Params: { id: string }; Body: Record<string, unknown> }>(
      '/api/v1/admin/softwares/:id',
      async (req, reply) => {
        if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '软件 id 非法' });
        const body = req.body ?? {};

        const licenses = ['free', 'freemium', 'paid', 'open_source', 'subscription'];
        if (body.license !== undefined && !licenses.includes(String(body.license))) {
          return reply.code(400).send({ error: 'license 取值非法' });
        }
        if (body.official_url !== undefined && !/^https?:\/\//.test(String(body.official_url).trim())) {
          return reply.code(400).send({ error: 'official_url 必须为 http(s) 地址' });
        }
        for (const opt of ['alias', 'price_desc', 'icon_url']) {
          if (body[opt] !== undefined && String(body[opt]).length > 255) {
            return reply.code(400).send({ error: `${opt} 不超过 255 字符` });
          }
        }
        for (const arr of ['platforms', 'tags']) {
          if (body[arr] !== undefined && (!Array.isArray(body[arr]) || body[arr].some((v) => typeof v !== 'string'))) {
            return reply.code(400).send({ error: `${arr} 必须为字符串数组` });
          }
        }

        const result = await store.updateSoftware(id, {
          name: body.name === undefined ? undefined : String(body.name).trim(),
          alias: body.alias === undefined ? undefined : String(body.alias),
          category: body.category === undefined ? undefined : String(body.category).trim(),
          description: body.description === undefined ? undefined : String(body.description).trim(),
          platforms: (body.platforms as string[] | undefined) ?? undefined,
          license: body.license === undefined ? undefined : String(body.license),
          price_desc: body.price_desc === undefined ? undefined : String(body.price_desc),
          official_url: body.official_url === undefined ? undefined : String(body.official_url).trim(),
          icon_url: body.icon_url === undefined ? undefined : String(body.icon_url),
          tags: (body.tags as string[] | undefined) ?? undefined,
        });
        if (!result.ok) {
          const errMap: Record<string, { code: number; msg: string }> = {
            not_found: { code: 404, msg: '软件不存在' },
            duplicate_name: { code: 409, msg: '软件名称已存在，拒绝重复收录' },
            invalid_category: { code: 400, msg: '品类不存在' },
            invalid_url: { code: 400, msg: 'official_url 域名非法，拒绝更新' },
          };
          return reply.code(errMap[result.error].code).send({ error: errMap[result.error].msg });
        }
        return { software: result.software };
      },
    );

    /** 软删软件：DELETE /api/v1/admin/softwares/:id */
    app.delete<{ Params: { id: string } }>('/api/v1/admin/softwares/:id', async (req, reply) => {
      if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '软件 id 非法' });
      const result = await store.softDeleteSoftware(id);
      if (!result.ok) return reply.code(404).send({ error: '软件不存在或已删除' });
      return { ok: true };
    });

    /** 审核/上下架：POST /api/v1/admin/softwares/:id/review { action, reason? } */
    app.post<{ Params: { id: string }; Body: { action?: string; reason?: string } }>(
      '/api/v1/admin/softwares/:id/review',
      async (req, reply) => {
        if (!guard(req as { headers: Record<string, unknown> }, reply)) return;
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: '软件 id 非法' });
        const action = String(req.body?.action ?? '');
        if (!['approve', 'reject', 'online', 'offline'].includes(action)) {
          return reply.code(400).send({ error: 'action 仅支持 approve/reject/online/offline' });
        }
        const reason = String(req.body?.reason ?? '').slice(0, 255);
        const result = await store.reviewSoftware(id, action as 'approve' | 'reject' | 'online' | 'offline', reason);
        if (!result.ok) {
          return reply.code(409).send({ error: '软件状态不满足该流转条件，操作失败' });
        }
        return { ok: true, action };
      },
    );
  };
}

/** 默认入口：PG Store 注入（生产注册） */
export default function admin(app: FastifyInstance, ctx: { adminToken: string }): Promise<void> {
  return createAdminPlugin(createPgAdminStore(), ctx.adminToken)(app);
}
