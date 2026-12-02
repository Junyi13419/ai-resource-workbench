import { query } from '../../db/pool.js';

/**
 * 软件大全数据层（software 模块）
 * 读路径全部走 SoftwareStore 抽象：PG 实现 + 单测 Fake 实现。
 * 一期规则：前台只暴露 status='published'（pending_review/rejected/offline 前台不可见）；
 * 软删以 status='offline' 表达（裁决 4），前台列表/详情恒带 status='published' 即天然排除软删。
 * 跳转审计与 redirect 模块同构（token + 日额度 + 审计落账），独立表 software_outlink_audit。
 */

export interface SoftwareRow {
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

export interface ListSoftwaresQuery {
  /** 筛选：品类（编码或品类 id，命中其一即过滤） */
  category?: string;
  /** 筛选：关键词（非空走分词 ILIKE，匹配名称/别名/简介） */
  keyword?: string;
  /** 筛选：运行平台（platforms jsonb 数组任一命中） */
  platform?: string;
  /** 筛选：授权类型 free/freemium/paid/open_source/subscription */
  license?: string;
  /** 排序：newest（默认，created_at DESC）/ hot（updated_at 近似）/ name */
  sort?: string;
  /** 页码（从 1 起） */
  page: number;
  /** 每页条数（上限 50） */
  pageSize: number;
}

export interface ListSoftwaresResult {
  items: SoftwareRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CategoryCount {
  id: string;
  name: string;
  count: number;
}

export interface OutlinkAuditRow {
  id: string;
  token: string;
  software_id: string | null;
  user_id: number | null;
  client_ip: string | null;
  target_url: string;
  outlink_domain: string | null;
  status: string;
  fail_reason: string | null;
  created_at: Date;
}

/** 软件数据层抽象 */
export interface SoftwareStore {
  /** 列表：多维筛选 + 排序 + 分页（前台仅 published） */
  listSoftwares(q: ListSoftwaresQuery): Promise<ListSoftwaresResult>;
  /** 详情：按 id 查，不存在返回 null（软删以 status=offline 表达，前台可见性由路由层判定） */
  getSoftware(id: number): Promise<SoftwareRow | null>;
  /** 搜索：名称/别名/简介关键词匹配，按更新时间排序，仅 published */
  searchSoftwares(keyword: string, limit: number): Promise<SoftwareRow[]>;
  /** 品类聚合：active 品类的 published 软件计数 Top N（筛选栏用，id 映射品类 code） */
  listCategories(limit: number): Promise<CategoryCount[]>;
  /** 统计当日已跳转次数（按 user_id 或 client_ip 维度） */
  countTodayOutlinks(dimension: { userId: number | null; clientIp: string }, since: Date): Promise<number>;
  /** 跳转审计落账 */
  writeOutlinkAudit(row: {
    token: string;
    softwareId: number | null;
    userId: number | null;
    clientIp: string | null;
    targetUrl: string;
    outlinkDomain: string | null;
    failReason: string | null;
    status: 'success' | 'failed';
  }): Promise<void>;
  /** 跳转审计列表（后台/运营排查） */
  listOutlinkAudits(limit: number): Promise<OutlinkAuditRow[]>;
}

/**
 * 搜索关键词分词：按标点/连接词切分，逐段做 ILIKE OR 匹配。
 * 与 resources 分词规则一致（模块独立约束：不引用 resources 代码，规则在此自维护一份，
 * 后续可抽取 common/search.ts 统一）。
 */
export function splitSearchSegments(keyword: string): string[] {
  return keyword
    .replace(/[，。！？、；：,.!?;:]/g, ' ')
    .split(
      /\s+|的|和|与|及|或|且|并|还|都|可以|有什么|什么|一个|一些|几个|所有|任何|类型|类|软件|怎么|在哪|哪里|输入|开通|领取|推荐|搜索|搜一下|搜|查找|查一下|查|找一下|找|相关|有没有|帮我|想|要|请|免费|付费/g,
    )
    .map((s) => s.trim())
    .filter((s) => s.length >= 1);
}

/** 归一化外链域名：取 http(s) URL 的 hostname（小写），非法 URL 返回 null */
export function normalizeOutlinkDomain(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.hostname.toLowerCase();
  } catch {
    return null;
  }
}

const SOFTWARE_COLUMNS = `s.id, s.name, s.alias, s.category, c.name AS category_name, s.description,
       s.platforms, s.license, s.price_desc, s.official_url, s.outlink_domain,
       s.icon_url, s.tags, s.source, s.status, s.created_at, s.updated_at`;

/** PG 实现 */
export function createPgSoftwareStore(q: { query: typeof query } = { query }): SoftwareStore {
  return {
    async listSoftwares(qry) {
      const where: string[] = [`s.status = 'published'`];
      const params: unknown[] = [];
      let p = 1;

      if (qry.category) {
        // 品类字典 code 即主键，筛选直接匹配编码
        params.push(qry.category);
        where.push(`s.category = $${p++}`);
      }
      if (qry.platform) {
        // jsonb_path_ops 索引命中：platforms @> '["Windows"]'
        params.push(JSON.stringify([qry.platform]));
        where.push(`s.platforms @> $${p++}::jsonb`);
      }
      if (qry.license) {
        params.push(qry.license);
        where.push(`s.license = $${p++}`);
      }
      if (qry.keyword) {
        const segments = splitSearchSegments(qry.keyword).slice(0, 8);
        segments.forEach((seg) => {
          params.push(seg);
          where.push(
            `(s.name ILIKE '%' || $${p++} || '%' OR coalesce(s.alias, '') ILIKE '%' || $${p++} || '%' OR s.description ILIKE '%' || $${p++} || '%')`,
          );
        });
      }

      const whereSql = `WHERE ${where.join(' AND ')}`;

      const sortSql =
        qry.sort === 'hot'
          ? 's.updated_at DESC, s.id DESC'
          : qry.sort === 'name'
            ? 's.name ASC, s.id DESC'
            : 's.created_at DESC, s.id DESC';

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
      const res = await q.query<SoftwareRow>(
        `SELECT ${SOFTWARE_COLUMNS}
           FROM software s
           LEFT JOIN software_category c ON c.code = s.category
           ${whereSql}
          ORDER BY ${sortSql}
          LIMIT $${p++} OFFSET $${p++}`,
        [...params, pageSize, (page - 1) * pageSize],
      );
      return { items: res.rows, total, page, pageSize };
    },

    async getSoftware(id) {
      const res = await q.query<SoftwareRow>(
        `SELECT ${SOFTWARE_COLUMNS}
           FROM software s
           LEFT JOIN software_category c ON c.code = s.category
          WHERE s.id = $1`,
        [id],
      );
      return (res.rowCount ?? 0) > 0 ? res.rows[0] : null;
    },

    /** 关键词搜索：名称/别名/简介分词 ILIKE 匹配，仅 published */
    async searchSoftwares(keyword, limit) {
      const segments = splitSearchSegments(keyword).slice(0, 8);
      const orClauses: string[] = [];
      const params: unknown[] = [];
      let idx = 1;
      segments.forEach((seg) => {
        const p = idx++;
        orClauses.push(
          `(s.name ILIKE '%' || $${p} || '%' OR coalesce(s.alias, '') ILIKE '%' || $${p} || '%' OR s.description ILIKE '%' || $${p} || '%')`,
        );
        params.push(seg);
      });
      const limitParam = idx;
      params.push(Math.min(Math.max(limit, 1), 50));

      const res = await q.query<SoftwareRow>(
        `SELECT ${SOFTWARE_COLUMNS}
           FROM software s
           LEFT JOIN software_category c ON c.code = s.category
          WHERE s.status = 'published'
            ${orClauses.length > 0 ? `AND (${orClauses.join(' OR ')})` : ''}
          ORDER BY s.updated_at DESC, s.id DESC
          LIMIT $${limitParam}`,
        params,
      );
      return res.rows;
    },

    /** 品类聚合：active 品类按 published 软件数排序 Top N（id 直接映射品类 code） */
    async listCategories(limit) {
      const res = await q.query<{ id: string; name: string; count: string }>(
        `SELECT c.code AS id, c.name, count(s.id)::text AS count
           FROM software_category c
           LEFT JOIN software s ON s.category = c.code
                              AND s.status = 'published'
          WHERE c.status = 'active'
          GROUP BY c.code, c.name
          ORDER BY count DESC NULLS LAST, c.sort ASC, c.name ASC
          LIMIT $1`,
        [Math.min(Math.max(limit, 1), 100)],
      );
      return res.rows.map((row) => ({ id: row.id, name: row.name, count: Number(row.count) }));
    },

    async countTodayOutlinks(dimension, since) {
      const res = await q.query<{ count: string }>(
        `SELECT count(*)::text AS count
           FROM software_outlink_audit
          WHERE created_at >= $1
            AND (
              ($2::bigint IS NOT NULL AND user_id = $2)
              OR ($2::bigint IS NULL AND client_ip = $3)
            )`,
        [since, dimension.userId, dimension.clientIp],
      );
      return Number(res.rows[0]?.count ?? '0');
    },

    async writeOutlinkAudit(row) {
      await q.query(
        `INSERT INTO software_outlink_audit (token, software_id, user_id, client_ip, target_url, outlink_domain, status, fail_reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [row.token, row.softwareId, row.userId, row.clientIp, row.targetUrl, row.outlinkDomain, row.status, row.failReason],
      );
    },

    async listOutlinkAudits(limit) {
      const res = await q.query<OutlinkAuditRow>(
        `SELECT id, token, software_id, user_id, client_ip, target_url, outlink_domain, status, fail_reason, created_at
           FROM software_outlink_audit
          ORDER BY created_at DESC, id DESC
          LIMIT $1`,
        [Math.min(Math.max(limit, 1), 100)],
      );
      return res.rows;
    },
  };
}
