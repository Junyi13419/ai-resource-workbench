import type { FastifyInstance } from 'fastify';
import { loadConfig } from '../../config/index.js';
import { verifyAuthToken } from '../user/token.js';
import { createSoftwareOutlinkToken, verifySoftwareOutlinkToken } from './token.js';
import { createPgSoftwareStore, normalizeOutlinkDomain, type SoftwareStore } from './store.js';

/**
 * 软件大全模块（软件大全板块）
 * 路由：
 * - GET  /api/v1/softwares              多维筛选 + 排序 + 分页（前台仅 published）
 * - GET  /api/v1/softwares/search       关键词搜索（名称/别名/简介）
 * - GET  /api/v1/softwares/categories   品类聚合 Top N（筛选栏）
 * - GET  /api/v1/softwares/:id          软件详情（非 published 按 404 语义）
 * - GET  /api/v1/softwares/:id/outlink      签发跳转凭据（published + 域名白名单校验 + 短时效 token）
 * - GET  /api/v1/softwares/:id/outlink/go   验签 + 域名二次校验 + 日额度 + 审计落账 + 302 跳转
 * 工厂模式：createSoftwarePlugin 支持注入 Store，便于路由层单测（FakeStore）。
 */
export function createSoftwarePlugin(store: SoftwareStore) {
  return async function software(app: FastifyInstance): Promise<void> {
    const cfg = loadConfig().software;

    /** 鉴权 Token 解析（可选）：登录用户按 user_id 维度计日额度，免登录按 client_ip 计 */
    function resolveUserId(req: { headers: Record<string, unknown> }): number | null {
      const auth = req.headers.authorization;
      if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
        try {
          return verifyAuthToken(auth.slice('Bearer '.length), cfg.outlinkSecret).userId;
        } catch {
          // 令牌无效时按免登录维度统计
        }
      }
      return null;
    }

    /** 列表：GET /api/v1/softwares?category=&keyword=&platform=&license=&sort=&page=&pageSize= */
    app.get<{
      Querystring: {
        category?: string; keyword?: string; platform?: string; license?: string;
        sort?: string; page?: string; pageSize?: string;
      };
    }>('/api/v1/softwares', async (req, reply) => {
      const q = req.query;
      const page = Math.max(Number(q.page ?? 1) || 1, 1);
      const pageSize = Math.min(Math.max(Number(q.pageSize ?? 20) || 20, 1), 50);

      // 枚举校验（架构契约取值集合）
      const licenses = ['free', 'freemium', 'paid', 'open_source', 'subscription'];
      if (q.license && !licenses.includes(q.license)) {
        return reply.code(400).send({ error: 'license 仅支持 free/freemium/paid/open_source/subscription' });
      }
      const sorts = ['newest', 'hot', 'name'];
      if (q.sort && !sorts.includes(q.sort)) {
        return reply.code(400).send({ error: 'sort 仅支持 newest/hot/name' });
      }

      const result = await store.listSoftwares({
        category: q.category,
        keyword: q.keyword,
        platform: q.platform,
        license: q.license,
        sort: q.sort,
        page,
        pageSize,
      });
      return result;
    });

    /** 关键词搜索：GET /api/v1/softwares/search?q=&limit=（静态路径，须先于 /:id 注册） */
    app.get<{ Querystring: { q?: string; limit?: string } }>('/api/v1/softwares/search', async (req, reply) => {
      const q = req.query.q?.trim();
      if (!q) {
        return reply.code(400).send({ error: '搜索关键词 q 必填' });
      }
      const items = await store.searchSoftwares(q, Number(req.query.limit ?? 20));
      return { items, keyword: q };
    });

    /** 品类聚合：GET /api/v1/softwares/categories?limit=（静态路径，须先于 /:id 注册） */
    app.get<{ Querystring: { limit?: string } }>('/api/v1/softwares/categories', async (req) => {
      const categories = await store.listCategories(Number(req.query.limit ?? 50));
      return { categories };
    });

    /** 详情：GET /api/v1/softwares/:id */
    app.get<{ Params: { id: string } }>('/api/v1/softwares/:id', async (req, reply) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.code(400).send({ error: '软件 id 非法' });
      }
      const software = await store.getSoftware(id);
      if (!software) {
        return reply.code(404).send({ error: '软件不存在' });
      }
      // 前台不暴露未发布软件（状态机契约），非 published 返回 404 语义
      if (software.status !== 'published') {
        return reply.code(404).send({ error: '软件不存在或未发布' });
      }
      return { software };
    });

    /** 签发跳转凭据：GET /api/v1/softwares/:id/outlink
     * 校验 published + official_url 域名与库中归一化 outlink_domain 一致，签发短时效 token。 */
    app.get<{ Params: { id: string } }>('/api/v1/softwares/:id/outlink', async (req, reply) => {
      if (!cfg.outlinkSecret) {
        return reply.code(503).send({ error: '未配置 SOFTWARE_OUTLINK_SECRET，跳转签发不可用' });
      }
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.code(400).send({ error: '软件 id 非法' });
      }
      const software = await store.getSoftware(id);
      if (!software) {
        return reply.code(404).send({ error: '软件不存在' });
      }
      // 软件已下架/未发布不签发（状态机契约）
      if (software.status !== 'published') {
        return reply.code(403).send({ error: '软件已下架或未发布，不提供跳转' });
      }
      // 外链域名白名单校验：目标 URL 域名必须与入库归一化记录一致，防开放重定向
      const domain = normalizeOutlinkDomain(software.official_url);
      if (!domain || domain !== software.outlink_domain) {
        return reply.code(403).send({ error: '软件外链域名不在白名单内，拒绝签发' });
      }

      const exp = Math.floor(Date.now() / 1000) + cfg.outlinkTokenTtlMinutes * 60;
      const token = createSoftwareOutlinkToken({ softwareId: id, targetUrl: software.official_url, exp }, cfg.outlinkSecret);
      return { url: software.official_url, token };
    });

    /** 跳转：GET /api/v1/softwares/:id/outlink/go?token=（验签 → 域名二次校验 → 日额度 → 审计 → 302） */
    app.get<{ Params: { id: string }; Querystring: { token?: string } }>(
      '/api/v1/softwares/:id/outlink/go',
      async (req, reply) => {
        if (!cfg.outlinkSecret) {
          return reply.code(503).send({ error: '未配置 SOFTWARE_OUTLINK_SECRET，跳转服务不可用' });
        }
        const token = req.query.token?.trim();
        if (!token) {
          return reply.code(400).send({ error: '跳转凭据 token 必填' });
        }

        let payload;
        try {
          payload = verifySoftwareOutlinkToken(token, cfg.outlinkSecret);
        } catch (err) {
          return reply.code(400).send({ error: `跳转 Token 校验失败：${(err as Error).message}` });
        }

        // Token 归属的软件必须与路径 :id 一致，防凭据挪用
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0 || payload.softwareId !== id) {
          return reply.code(400).send({ error: '跳转 Token 与软件不匹配' });
        }

        // 日额度维度：登录用户按 user_id 计，免登录按 client_ip 计（审计留痕同样使用该维度）
        const userId = resolveUserId(req);

        const software = await store.getSoftware(payload.softwareId);
        if (!software) {
          return reply.code(404).send({ error: '软件不存在' });
        }
        if (software.status !== 'published') {
          // 审计留痕：签发后软件被下架/撤回，阻断跳转并记录原因
          await store.writeOutlinkAudit({
            token,
            softwareId: payload.softwareId,
            userId,
            clientIp: req.ip ?? '',
            targetUrl: payload.targetUrl,
            outlinkDomain: normalizeOutlinkDomain(payload.targetUrl),
            failReason: 'software_offline',
            status: 'failed',
          });
          return reply.code(403).send({ error: '软件已下架或未发布，跳转已阻断' });
        }
        // 跳转端点二次校验：Token 目标地址域名必须与库中当前归一化记录一致（签发后域名可能被变更）
        const domain = normalizeOutlinkDomain(payload.targetUrl);
        if (!domain || domain !== software.outlink_domain) {
          await store.writeOutlinkAudit({
            token,
            softwareId: payload.softwareId,
            userId,
            clientIp: req.ip ?? '',
            targetUrl: payload.targetUrl,
            outlinkDomain: domain,
            failReason: 'domain_mismatch',
            status: 'failed',
          });
          return reply.code(403).send({ error: '跳转目标域名与库中记录不一致，已阻断' });
        }

        const since = new Date(new Date().setHours(0, 0, 0, 0));
        const used = await store.countTodayOutlinks({ userId, clientIp: req.ip ?? '' }, since);
        if (used >= cfg.outlinkDailyLimit) {
          await store.writeOutlinkAudit({
            token,
            softwareId: payload.softwareId,
            userId,
            clientIp: req.ip ?? '',
            targetUrl: payload.targetUrl,
            outlinkDomain: domain,
            failReason: 'daily_limit_exceeded',
            status: 'failed',
          });
          return reply.code(403).send({ error: `当日跳转额度已用尽（${cfg.outlinkDailyLimit} 次/日），请明日再来` });
        }

        await store.writeOutlinkAudit({
          token,
          softwareId: payload.softwareId,
          userId,
          clientIp: req.ip ?? '',
          targetUrl: payload.targetUrl,
          outlinkDomain: domain,
          failReason: null,
          status: 'success',
        });
        return reply.redirect(payload.targetUrl, 302);
      },
    );
  };
}

/** 默认入口：PG Store 注入（生产注册） */
export default function software(app: FastifyInstance): Promise<void> {
  return createSoftwarePlugin(createPgSoftwareStore())(app);
}
