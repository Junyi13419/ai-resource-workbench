import { query } from '../../db/pool.js';
import { splitSearchSegments, normalizeOutlinkDomain } from '../software/store.js';

/**
 * 后台管理数据层（W6 后台）
 * 一期职责：资源审核流转（pending_review → published/rejected）、上下架、
 * 平台启停、采集任务列表、导流审计查看。
 * 状态流转全部写 resource_status_log 留痕（拍板 C-3 一期纯人工初审）。
 * 扩展：软件大全管理（增/改/软删/审核/上下架）+ 软件跳转审计查看。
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

/** 软件管理行（后台全字段视图，联表回填品类名） */
export interface AdminSoftwareRow {
  id: string;
  name: string;
  alias: string | null;
  category: string;
  category_name: string | null;
  description: string;
  platforms: string[];
  license: string;
  price_desc: string | null;
  official_url: string;
  outlink_domain: string;
  icon_url: string | null;
  tags: string[];
  source: string;
  status: string;
  created_at: Date;
  updated_at: Date;
}

export interface AdminSoftwareListQuery {
  /** 状态过滤，传 all（默认）看全量，支持 pending_review/published/rejected/offline */
  status?: string;
  /** 关键词（名称/别名，分词 ILIKE） */
  keyword?: string;
  page: number;
  pageSize: number;
}

export interface AdminSoftwareListResult {
  items: AdminSoftwareRow[];
  total: number;
  page: number;
  pageSize: number;
}

/** 新建软件入参（审核状态由数据层默认置 pending_review，路由不传） */
export interface CreateSoftwareInput {
  name: string;
  alias?: string | null;
  category: string;
  description: string;
  platforms?: string[];
  license: string;
  price_desc?: string | null;
  official_url: string;
  icon_url?: string | null;
  tags?: string[];
  source?: string;
}

/** 更新软件入参（全部可选，仅更新提供的字段；审核状态不变） */
export interface UpdateSoftwareInput {
  name?: string;
  alias?: string | null;
  category?: string;
  description?: string;
  platforms?: string[];
  license?: string;
  price_desc?: string | null;
  official_url?: string;
  icon_url?: string | null;
  tags?: string[];
}

export interface SoftwareOutlinkAuditRow {
  id: string;
  token: string;
  software_id: string | null;
  software_name: string | null;
  user_id: number | null;
  client_ip: string | null;
  target_url: string;
  outlink_domain: string | null;
  status: string;
  fail_reason: string | null;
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
  /** 软件列表（后台可见全量状态，默认全量，支持关键词） */
  listSoftwaresAdmin(q: AdminSoftwareListQuery): Promise<AdminSoftwareListResult>;
  /** 新建软件（默认 pending_review；outlink_domain 入库归一化；重名/品类非法/URL 非法返回对应错误） */
  createSoftware(input: CreateSoftwareInput): Promise<
    | { ok: true; software: AdminSoftwareRow }
    | { ok: false; error: 'duplicate_name' | 'invalid_category' | 'invalid_url' }
  >;
  /** 更新软件（仅更新提供字段；outlink_domain 随 official_url 联动归一化） */
  updateSoftware(id: number, input: UpdateSoftwareInput): Promise<
    | { ok: true; software: AdminSoftwareRow }
    | { ok: false; error: 'not_found' | 'duplicate_name' | 'invalid_category' | 'invalid_url' }
  >;
  /** 软删（status 置 offline，前台仅 published 天然不可见） */
  softDeleteSoftware(id: number): Promise<{ ok: boolean }>;
  /** 审核流转：approve（→published）/ reject（→rejected）/ online（→published）/ offline（→offline） */
  reviewSoftware(id: number, action: 'approve' | 'reject' | 'online' | 'offline', reason?: string): Promise<{ ok: boolean }>;
  /** 软件跳转审计列表 */
  listSoftwareOutlinkAudit(limit: number): Promise<SoftwareOutlinkAuditRow[]>;
}

const VALID_STATUSES = ['pending_review', 'published', 'rejected', 'expired', 'offline', 'archived', 'all'];
/** 软件状态机取值（软件大全：published/pending_review/rejected/offline，加 all 全量视图） */
const VALID_SOFTWARE_STATUSES = ['pending_review', 'published', 'rejected', 'offline', 'all'];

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

    async listSoftwaresAdmin(qry) {
      const where: string[] = [];
      const params: unknown[] = [];
      let p = 1;

      if (qry.status && qry.status !== 'all') {
        params.push(qry.status);
        where.push(`s.status = $${p++}`);
      }
      if (qry.keyword) {
        const segments = splitSearchSegments(qry.keyword).slice(0, 8);
        segments.forEach((seg) => {
          // name 与 alias 各用一个占位符，故每段需传 2 个参数
          params.push(seg, seg);
          where.push(
            `(s.name ILIKE '%' || $${p++} || '%' OR coalesce(s.alias, '') ILIKE '%' || $${p++} || '%')`,
          );
        });
      }

      // status=all 且无关键词时 where 为空，需保护避免裸 WHERE
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

      const countRes = await q.query<{ total: string }>(
        `SELECT count(*)::text AS total
           FROM software s
           LEFT JOIN software_category c ON c.code = s.category
           ${whereSql}`,
        params,
      );
      const total = Number(countRes.rows[0]?.total ?? '0');

      const page = Math.max(qry.page, 1);
      const pageSize = Math.min(Math.max(qry.pageSize, 1), 50);
      const res = await q.query<AdminSoftwareRow>(
        `SELECT s.id, s.name, s.alias, s.category, c.name AS category_name, s.description,
                s.platforms, s.license, s.price_desc, s.official_url, s.outlink_domain,
                s.icon_url, s.tags, s.source, s.status, s.created_at, s.updated_at
           FROM software s
           LEFT JOIN software_category c ON c.code = s.category
           ${whereSql}
          ORDER BY s.updated_at DESC, s.id DESC
          LIMIT $${p++} OFFSET $${p++}`,
        [...params, pageSize, (page - 1) * pageSize],
      );
      return { items: res.rows, total, page, pageSize };
    },

    async createSoftware(input) {
      // 入库归一化外链域名（白名单校验依据）
      const domain = normalizeOutlinkDomain(input.official_url);
      if (!domain) {
        return { ok: false, error: 'invalid_url' };
      }
      // 品类必须存在于字典表（品类字典 code 即主键）
      const cat = await q.query<{ code: string }>(
        `SELECT code FROM software_category WHERE code = $1`,
        [input.category],
      );
      if ((cat.rowCount ?? 0) === 0) {
        return { ok: false, error: 'invalid_category' };
      }
      const ins = await q.query<{ id: string }>(
        `INSERT INTO software (name, alias, category, description, platforms, license, price_desc,
                              official_url, outlink_domain, icon_url, tags, source, status)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11::jsonb, $12, 'pending_review')
         ON CONFLICT (name) DO NOTHING
         RETURNING id`,
        [
          input.name,
          input.alias ?? null,
          input.category,
          input.description,
          JSON.stringify(input.platforms ?? []),
          input.license,
          input.price_desc ?? null,
          input.official_url,
          domain,
          input.icon_url ?? null,
          JSON.stringify(input.tags ?? []),
          input.source ?? 'manual',
        ],
      );
      if ((ins.rowCount ?? 0) === 0) {
        return { ok: false, error: 'duplicate_name' };
      }
      const row = await q.query<AdminSoftwareRow>(
        `SELECT s.id, s.name, s.alias, s.category, c.name AS category_name, s.description,
                s.platforms, s.license, s.price_desc, s.official_url, s.outlink_domain,
                s.icon_url, s.tags, s.source, s.status, s.created_at, s.updated_at
           FROM software s
           LEFT JOIN software_category c ON c.code = s.category
          WHERE s.id = $1`,
        [ins.rows[0].id],
      );
      return row.rows[0] ? { ok: true, software: row.rows[0] } : { ok: false, error: 'invalid_category' };
    },

    async updateSoftware(id, input) {
      const existing = await q.query<{ id: string }>(
        `SELECT id FROM software WHERE id = $1`,
        [id],
      );
      if ((existing.rowCount ?? 0) === 0) {
        return { ok: false, error: 'not_found' };
      }
      if (input.name !== undefined) {
        const dup = await q.query<{ id: string }>(
          `SELECT id FROM software WHERE name = $1 AND id <> $2`,
          [input.name, id],
        );
        if ((dup.rowCount ?? 0) > 0) {
          return { ok: false, error: 'duplicate_name' };
        }
      }
      if (input.category !== undefined) {
        const cat = await q.query<{ code: string }>(
          `SELECT code FROM software_category WHERE code = $1`,
          [input.category],
        );
        if ((cat.rowCount ?? 0) === 0) {
          return { ok: false, error: 'invalid_category' };
        }
      }
      let domain: string | null = null;
      if (input.official_url !== undefined) {
        domain = normalizeOutlinkDomain(input.official_url);
        if (!domain) {
          return { ok: false, error: 'invalid_url' };
        }
      }

      const sets: string[] = ['updated_at = now()'];
      const params: unknown[] = [];
      let p = 1;
      const setField = (col: string, val: unknown) => {
        sets.push(`${col} = $${p++}`);
        params.push(val);
      };
      if (input.name !== undefined) setField('name', input.name);
      if (input.alias !== undefined) setField('alias', input.alias);
      if (input.category !== undefined) setField('category', input.category);
      if (input.description !== undefined) setField('description', input.description);
      if (input.license !== undefined) setField('license', input.license);
      if (input.price_desc !== undefined) setField('price_desc', input.price_desc);
      if (input.icon_url !== undefined) setField('icon_url', input.icon_url);
      if (input.platforms !== undefined) {
        sets.push(`platforms = $${p++}::jsonb`);
        params.push(JSON.stringify(input.platforms));
      }
      if (input.tags !== undefined) {
        sets.push(`tags = $${p++}::jsonb`);
        params.push(JSON.stringify(input.tags));
      }
      if (input.official_url !== undefined) {
        sets.push(`official_url = $${p++}`, `outlink_domain = $${p++}`);
        params.push(input.official_url, domain);
      }

      params.push(id);
      const upd = await q.query(
        `UPDATE software SET ${sets.join(', ')}
          WHERE id = $${p}`,
        params,
      );
      if ((upd.rowCount ?? 0) === 0) {
        return { ok: false, error: 'not_found' };
      }
      const row = await q.query<AdminSoftwareRow>(
        `SELECT s.id, s.name, s.alias, s.category, c.name AS category_name, s.description,
                s.platforms, s.license, s.price_desc, s.official_url, s.outlink_domain,
                s.icon_url, s.tags, s.source, s.status, s.created_at, s.updated_at
           FROM software s
           LEFT JOIN software_category c ON c.code = s.category
          WHERE s.id = $1`,
        [id],
      );
      return row.rows[0] ? { ok: true, software: row.rows[0] } : { ok: false, error: 'not_found' };
    },

    async softDeleteSoftware(id) {
      // 软删统一用 status=offline（无 deleted_at 列），离线态前台天然不可见
      const res = await q.query<{ id: string }>(
        `UPDATE software SET status = 'offline', updated_at = now()
          WHERE id = $1 AND status <> 'offline'
          RETURNING id`,
        [id],
      );
      return (res.rowCount ?? 0) > 0 ? { ok: true } : { ok: false };
    },

    async reviewSoftware(id, action, reason) {
      const transitions: Record<string, { sql: string }> = {
        approve: {
          sql: `UPDATE software SET status = 'published', updated_at = now()
                 WHERE id = $1 AND status = 'pending_review'`,
        },
        reject: {
          sql: `UPDATE software SET status = 'rejected', updated_at = now()
                 WHERE id = $1 AND status = 'pending_review'`,
        },
        online: {
          sql: `UPDATE software SET status = 'published', updated_at = now()
                 WHERE id = $1 AND status IN ('offline', 'rejected')`,
        },
        offline: {
          sql: `UPDATE software SET status = 'offline', updated_at = now()
                 WHERE id = $1 AND status = 'published'`,
        },
      };
      const t = transitions[action];
      const res = await q.query<{ id: string }>(`${t.sql} RETURNING id`, [id]);
      return (res.rowCount ?? 0) > 0 ? { ok: true } : { ok: false };
    },

    async listSoftwareOutlinkAudit(limit) {
      const res = await q.query<SoftwareOutlinkAuditRow>(
        `SELECT a.id, a.token, a.software_id, a.user_id, a.client_ip, a.target_url,
                a.outlink_domain, a.status, a.fail_reason, a.created_at,
                s.name AS software_name
           FROM software_outlink_audit a
           LEFT JOIN software s ON s.id = a.software_id
          ORDER BY a.created_at DESC
          LIMIT $1`,
        [Math.min(Math.max(limit, 1), 100)],
      );
      return res.rows;
    },
  };
}

export { VALID_STATUSES, VALID_SOFTWARE_STATUSES };
