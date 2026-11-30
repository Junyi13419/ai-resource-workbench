import { query } from '../../db/pool.js';

/**
 * 资源服务数据层（W3 资源服务）
 * 读路径全部走 ResourceStore 抽象：PG 实现 + 单测 Fake 实现。
 * 一期规则（拍板 C-3）：前台只暴露 status='published'；pending_review 仅后台可见。
 */

export interface ResourceRow {
  id: string;
  platform_id: string;
  platform_name: string | null;
  activity_id: string | null;
  title: string;
  activity_title: string | null;
  quota_desc: string | null;
  frequency_desc: string | null;
  region: string;
  claim_method: string;
  deadline_at: Date | null;
  risk_note: string | null;
  risk_level: number;
  status: string;
  data_status: string;
  source_url: string | null;
  tags: string[];
  first_seen_at: Date;
  last_seen_at: Date;
  created_at: Date;
}

export interface ListResourcesQuery {
  /** 筛选：平台（name 或 id） */
  platform?: string;
  /** 筛选：标签（任一命中） */
  tag?: string;
  /** 筛选：领取方式 free/points/code/vip（拍板 A-1） */
  claimMethod?: string;
  /** 筛选：地区 domestic/overseas（拍板 A-2） */
  region?: string;
  /** 状态过滤：默认 published（前台），admin 可传 all 看全量 */
  status?: string;
  /** 排序：newest（默认）/ deadline / hot */
  sort?: string;
  /** 页码（从 1 起） */
  page: number;
  /** 每页条数（上限 50） */
  pageSize: number;
}

export interface ListResourcesResult {
  items: ResourceRow[];
  total: number;
  page: number;
  pageSize: number;
}

/** 资源数据层抽象 */
export interface ResourceStore {
  /** 列表：多维筛选 + 排序 + 分页 */
  listResources(q: ListResourcesQuery): Promise<ListResourcesResult>;
  /** 详情：按 id 查，不存在返回 null */
  getResource(id: string | number): Promise<ResourceRow | null>;
  /** 搜索：标题/摘要关键词匹配（tsvector + trgm），按相关度排序 */
  searchResources(keyword: string, limit: number): Promise<ResourceRow[]>;
  /** 语义检索：pgvector 余弦距离，按相似度排序（一期无 embedding 写入时降级空结果） */
  semanticSearch(embedding: number[], limit: number): Promise<ResourceRow[]>;
  /** 标签聚合：published 资源标签频次 Top N */
  listTags(limit: number): Promise<Array<{ tag: string; count: number }>>;
  /** 平台列表：启用平台的精简信息（前端筛选下拉用） */
  listPlatforms(): Promise<Array<{ id: number; name: string; kind: string }>>;
}

/**
 * 搜索关键词分词：按标点/连接词/疑问词/查询动词切分，逐段做 ILIKE OR 匹配。
 * 解决自然语言整句（如"生图相关的资源""免费且国内的资源"）无法子串命中的问题。
 * 注意："兑换码"不切分（兑换 仅在不后接"码"时切），"搜索/查找"整体优先于单字。
 */
export function splitSearchSegments(keyword: string): string[] {
  return keyword
    .replace(/[，。！？、；：,.!?;:]/g, ' ')
    .split(
      /\s+|的|和|与|及|或|且|并|还|都|可以|有什么|什么|一个|一些|几个|所有|任何|类型|类|资源|怎么|在哪|哪里|输入|开通|领取|推荐|搜索|搜一下|搜|查找|查一下|查|找一下|找|相关|有没有|帮我|想|要|请|兑换(?!码)/g,
    )
    .map((s) => s.trim())
    .filter((s) => s.length >= 1);
}

/** PG 实现 */
export function createPgResourceStore(q: { query: typeof query } = { query }): ResourceStore {
  return {
    async listResources(qry) {
      const where: string[] = [];
      const params: unknown[] = [];
      let p = 1;

      const status = qry.status === 'all' ? null : qry.status ?? 'published';
      if (status) {
        params.push(status);
        where.push(`r.status = $${p++}`);
      }
      if (qry.platform) {
        params.push(qry.platform);
        where.push(`(p.name = $${p++} OR p.id = $${p++}::bigint)`);
      }
      if (qry.claimMethod) {
        params.push(qry.claimMethod);
        where.push(`r.claim_method = $${p++}`);
      }
      if (qry.region) {
        params.push(qry.region);
        where.push(`r.region = $${p++}`);
      }
      if (qry.tag) {
        params.push(`%"${qry.tag}"%`);
        where.push(`r.tags::text LIKE $${p++}`);
      }

      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

      const sortSql =
        qry.sort === 'deadline'
          ? 'r.deadline_at ASC NULLS LAST, r.id DESC'
          : qry.sort === 'hot'
            ? 'r.last_seen_at DESC, r.id DESC'
            : 'r.created_at DESC, r.id DESC';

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
      const res = await q.query<ResourceRow>(
        `SELECT r.id, r.platform_id, p.name AS platform_name, r.activity_id, r.title, r.activity_title,
                r.quota_desc, r.frequency_desc, r.region, r.claim_method, r.deadline_at, r.risk_note,
                r.risk_level, r.status, r.data_status, r.source_url, r.tags,
                r.first_seen_at, r.last_seen_at, r.created_at
           FROM resource r
           LEFT JOIN platform p ON p.id = r.platform_id
           ${whereSql}
          ORDER BY ${sortSql}
          LIMIT $${p++} OFFSET $${p++}`,
        [...params, pageSize, (page - 1) * pageSize],
      );
      return { items: res.rows, total, page, pageSize };
    },

    async getResource(id) {
      const res = await q.query<ResourceRow>(
        `SELECT r.id, r.platform_id, p.name AS platform_name, r.activity_id, r.title, r.activity_title,
                r.quota_desc, r.frequency_desc, r.region, r.claim_method, r.deadline_at, r.risk_note,
                r.risk_level, r.status, r.data_status, r.source_url, r.tags,
                r.first_seen_at, r.last_seen_at, r.created_at
           FROM resource r
           LEFT JOIN platform p ON p.id = r.platform_id
          WHERE r.id = $1`,
        [id],
      );
      return (res.rowCount ?? 0) > 0 ? res.rows[0] : null;
    },

    /** 关键词搜索：标题/摘要匹配（分词 OR + 全文检索 + trigram 三级兜底） */
    async searchResources(keyword, limit) {
      // 关键词分词：按空格/连接词/标点切分，逐段做 ILIKE OR 匹配，
      // 解决自然语言整句（如"生图相关的资源"）无法子串命中的问题。
      const segments = splitSearchSegments(keyword);
      const segParams = segments.slice(0, 8);
      const orClauses: string[] = [];
      const params: unknown[] = [];
      let idx = 1;
      if (segParams.length > 0) {
        segParams.forEach((seg, i) => {
          const p = idx++;
          orClauses.push(`(r.title ILIKE '%' || $${p} || '%' OR coalesce(r.quota_desc, '') ILIKE '%' || $${p} || '%')`);
          params.push(seg);
        });
      }
      const tsParam = idx++;
      params.push(keyword.replace(/\s+/g, ' ').trim());
      const limitParam = idx;
      params.push(Math.min(Math.max(limit, 1), 50));

      const res = await q.query<ResourceRow>(
        `SELECT r.id, r.platform_id, p.name AS platform_name, r.activity_id, r.title, r.activity_title,
                r.quota_desc, r.frequency_desc, r.region, r.claim_method, r.deadline_at, r.risk_note,
                r.risk_level, r.status, r.data_status, r.source_url, r.tags,
                r.first_seen_at, r.last_seen_at, r.created_at
           FROM resource r
           LEFT JOIN platform p ON p.id = r.platform_id
          WHERE r.status = 'published'
            AND (to_tsvector('simple', coalesce(r.title, '') || ' ' || coalesce(r.quota_desc, '')) @@ plainto_tsquery('simple', $${tsParam})
                 OR r.title % $${tsParam}
                 ${orClauses.length > 0 ? 'OR ' + orClauses.join(' OR ') : ''})
          ORDER BY r.last_seen_at DESC
          LIMIT $${limitParam}`,
        params,
      );
      return res.rows;
    },

    async semanticSearch(embedding, limit) {
      const res = await q.query<ResourceRow>(
        `SELECT r.id, r.platform_id, p.name AS platform_name, r.activity_id, r.title, r.activity_title,
                r.quota_desc, r.frequency_desc, r.region, r.claim_method, r.deadline_at, r.risk_note,
                r.risk_level, r.status, r.data_status, r.source_url, r.tags,
                r.first_seen_at, r.last_seen_at, r.created_at
           FROM resource r
           LEFT JOIN platform p ON p.id = r.platform_id
           JOIN resource_vector rv ON rv.resource_id = r.id
          WHERE r.status = 'published'
          ORDER BY rv.embedding <=> $1::vector
          LIMIT $2`,
        [`[${embedding.join(',')}]`, Math.min(Math.max(limit, 1), 50)],
      );
      return res.rows;
    },

    async listTags(limit) {
      const res = await q.query<{ tag: string; count: string }>(
        `SELECT jsonb_array_elements_text(r.tags)::text AS tag, count(*)::text AS count
           FROM resource r
          WHERE r.status = 'published'
          GROUP BY tag
          ORDER BY count DESC, tag
          LIMIT $1`,
        [Math.min(Math.max(limit, 1), 100)],
      );
      return res.rows.map((row) => ({ tag: row.tag, count: Number(row.count) }));
    },

    async listPlatforms() {
      const res = await q.query<{ id: string; name: string; kind: string }>(
        `SELECT id, name, kind FROM platform WHERE enabled ORDER BY kind, name`,
      );
      return res.rows.map((row) => ({ id: Number(row.id), name: row.name, kind: row.kind }));
    },
  };
}
