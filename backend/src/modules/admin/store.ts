import { query } from '../../db/pool.js';

/**
 * 后台管理数据层（W6 后台）
 * 一期职责：资源审核流转（pending_review → published/rejected）、上下架、
 * 平台启停、采集任务列表、导流审计查看。
 * 状态流转全部写 resource_status_log 留痕（拍板 C-3 一期纯人工初审）。
 */

export interface AdminResourceRow {
  id: string;
  platform_id: string;
  platform_name: string | null;
  title: string;
  region: string;
  claim_method: string;
  status: string;
  data_status: string;
  deadline_at: Date | null;
  claim_status: string | null;
  updated_at: Date;
  created_at: Date;
}

export interface AdminListQuery {
  /** 状态过滤，默认 pending_review（审核队列）；传 all 看全量 */
  status?: string;
  page: number;
  pageSize: number;
}

export interface AdminListResult {
  items: AdminResourceRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PlatformRow {
  id: string;
  name: string;
  kind: string;
  enabled: boolean;
  base_url: string | null;
  created_at: Date;
}

export interface CollectTaskRow {
  id: string;
  platform_name: string | null;
  task_type: string;
  status: string;
  last_run_at: Date | null;
  next_run_at: Date | null;
  created_at: Date;
}

export interface RedirectAuditRow {
  id: string;
  token: string;
  user_id: string | null;
  client_ip: string | null;
  target_url: string;
  platform_name: string | null;
  status: string;
  created_at: Date;
}

/** 后台数据层抽象 */
export interface AdminStore {
  /** 资源列表（后台可见全量状态，默认审核队列 pending_review） */
  listResources(q: AdminListQuery): Promise<AdminListResult>;
  /** 审核通过：pending_review → published */
  approveResource(id: number): Promise<{ ok: boolean }>;
  /** 审核驳回：pending_review → rejected（带原因留痕） */
  rejectResource(id: number, reason: string): Promise<{ ok: boolean }>;
  /** 上架：offline/rejected → published */
  setResourceOnline(id: number): Promise<{ ok: boolean }>;
  /** 下架：published → offline */
  setResourceOffline(id: number): Promise<{ ok: boolean }>;
  /** 平台信息 */
  getPlatform(id: number): Promise<PlatformRow | null>;
  /** 全量平台列表（含禁用，后台管理用） */
  listAllPlatforms(): Promise<PlatformRow[]>;
  /** 平台启用/停用 */
  setPlatformEnabled(id: number, enabled: boolean): Promise<{ ok: boolean }>;
  /** 采集任务列表 */
  listCollectTasks(limit: number): Promise<CollectTaskRow[]>;
  /** 导流审计列表 */
  listRedirectAudit(limit: number): Promise<RedirectAuditRow[]>;
}

const VALID_STATUSES = ['pending_review', 'published', 'rejected', 'expired', 'offline', 'archived', 'all'];

/** PG 实现 */
export function createPgAdminStore(q: { query: typeof query } = { query }): AdminStore {
  return {
    async listResources(qry) {
      const where: string[] = [];
      const params: unknown[] = [];
      const status = qry.status === 'all' ? null : qry.status ?? 'pending_review';
      if (status) {
        params.push(status);
        where.push(`r.status = $${params.length}`);
      }
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

      const countRes = await q.query<{ total: string }>(
        `SELECT count(*)::text AS total
           FROM resource r
           LEFT JOIN platform p ON p.id = r.platform_id
           ${whereSql}`,
        params,
      );
      const total = Number(countRes.rows[0]?.total ?? '0');

      const page = Math.max(qry.page, 1);
      const pageSize = Math.min(Math.max(qry.pageSize, 1), 50);
      const res = await q.query<AdminResourceRow>(
        `SELECT r.id, r.platform_id, p.name AS platform_name, r.title, r.region, r.claim_method,
                r.status, r.data_status, r.deadline_at, r.claim_status, r.updated_at, r.created_at
           FROM resource r
           LEFT JOIN platform p ON p.id = r.platform_id
           ${whereSql}
          ORDER BY r.updated_at DESC, r.id DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, (page - 1) * pageSize],
      );
      return { items: res.rows, total, page, pageSize };
    },

    async approveResource(id) {
      const res = await q.query<{ id: string }>(
        `UPDATE resource SET status = 'published', updated_at = now()
          WHERE id = $1 AND status = 'pending_review'
          RETURNING id`,
        [id],
      );
      if ((res.rowCount ?? 0) > 0) {
        await q.query(
          `INSERT INTO resource_status_log (resource_id, from_status, to_status, reason)
           VALUES ($1, 'pending_review', 'published', '人工审核通过')`,
          [id],
        );
        return { ok: true };
      }
      return { ok: false };
    },

    async rejectResource(id, reason) {
      const res = await q.query<{ id: string }>(
        `UPDATE resource SET status = 'rejected', updated_at = now()
          WHERE id = $1 AND status = 'pending_review'
          RETURNING id`,
        [id],
      );
      if ((res.rowCount ?? 0) > 0) {
        await q.query(
          `INSERT INTO resource_status_log (resource_id, from_status, to_status, reason)
           VALUES ($1, 'pending_review', 'rejected', $2)`,
          [id, reason || '人工审核驳回'],
        );
        return { ok: true };
      }
      return { ok: false };
    },

    async setResourceOnline(id) {
      const res = await q.query<{ id: string }>(
        `UPDATE resource SET status = 'published', updated_at = now()
          WHERE id = $1 AND status IN ('offline', 'rejected')
          RETURNING id`,
        [id],
      );
      if ((res.rowCount ?? 0) > 0) {
        await q.query(
          `INSERT INTO resource_status_log (resource_id, from_status, to_status, reason)
           VALUES ($1, 'offline', 'published', '人工上架')`,
          [id],
        );
        return { ok: true };
      }
      return { ok: false };
    },

    async setResourceOffline(id) {
      const res = await q.query<{ id: string }>(
        `UPDATE resource SET status = 'offline', updated_at = now()
          WHERE id = $1 AND status = 'published'
          RETURNING id`,
        [id],
      );
      if ((res.rowCount ?? 0) > 0) {
        await q.query(
          `INSERT INTO resource_status_log (resource_id, from_status, to_status, reason)
           VALUES ($1, 'published', 'offline', '人工下架')`,
          [id],
        );
        return { ok: true };
      }
      return { ok: false };
    },

    async getPlatform(id) {
      const res = await q.query<PlatformRow>(
        `SELECT id, name, kind, enabled, base_url, created_at FROM platform WHERE id = $1`,
        [id],
      );
      return (res.rowCount ?? 0) > 0 ? res.rows[0] : null;
    },

    async listAllPlatforms() {
      const res = await q.query<PlatformRow>(
        `SELECT id, name, kind, enabled, base_url, created_at FROM platform ORDER BY kind, name`,
      );
      return res.rows;
    },

    async setPlatformEnabled(id, enabled) {
      const res = await q.query<{ id: string }>(
        `UPDATE platform SET enabled = $2, updated_at = now()
          WHERE id = $1
          RETURNING id`,
        [id, enabled],
      );
      return (res.rowCount ?? 0) > 0 ? { ok: true } : { ok: false };
    },

    async listCollectTasks(limit) {
      const res = await q.query<CollectTaskRow>(
        `SELECT t.id, t.task_type, t.status, t.last_run_at, t.next_run_at, t.created_at,
                p.name AS platform_name
           FROM collect_task t
           LEFT JOIN platform p ON p.id = t.platform_id
          ORDER BY t.id DESC
          LIMIT $1`,
        [Math.min(Math.max(limit, 1), 100)],
      );
      return res.rows;
    },

    async listRedirectAudit(limit) {
      const res = await q.query<RedirectAuditRow>(
        `SELECT a.id, a.token, a.user_id, a.client_ip, a.target_url, a.status, a.created_at,
                p.name AS platform_name
           FROM redirect_audit a
           LEFT JOIN platform p ON p.id = a.platform_id
          ORDER BY a.created_at DESC
          LIMIT $1`,
        [Math.min(Math.max(limit, 1), 100)],
      );
      return res.rows;
    },
  };
}

export { VALID_STATUSES };
