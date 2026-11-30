import { query } from '../../db/pool.js';

/**
 * 大屏统计数据层（W6 大屏）
 * screen_stat 预聚合表一期预留：数据量小、聚合口径稳定前，直接实时聚合即可，
 * 后续上量后再落预聚合 + T+1 调度回填（表结构已就绪，UNIQUE(stat_date, metric_key)）。
 */

export interface ScreenSummary {
  /** 资源总量 / 已发布 / 待审核 */
  resourceTotal: number;
  resourcePublished: number;
  resourcePending: number;
  /** 平台总量 / 启用数 */
  platformTotal: number;
  platformEnabled: number;
  /** 领取数（claim_status = claimed） */
  claimCount: number;
  /** 收藏数 */
  favoriteCount: number;
  /** 订阅数（active） */
  subscriptionCount: number;
  /** 导流次数（审计成功 + 失败全量） */
  redirectCount: number;
}

export interface TrendPoint {
  /** 日期 YYYY-MM-DD */
  date: string;
  /** 当日新增资源数 */
  resources: number;
  /** 当日导流次数 */
  redirects: number;
  /** 当日新增领取数 */
  claims: number;
}

export interface PlatformDist {
  platform: string;
  kind: string;
  count: number;
}

export interface ClaimMethodDist {
  claim_method: string;
  count: number;
}

export interface TagDist {
  tag: string;
  count: number;
}

export interface ScreenStats {
  summary: ScreenSummary;
  trend: TrendPoint[];
  platforms: PlatformDist[];
  claimMethods: ClaimMethodDist[];
  tags: TagDist[];
}

/** 大屏数据层抽象 */
export interface ScreenStore {
  /** 全量聚合统计（summary + trend + distributions） */
  getStats(days: number): Promise<ScreenStats>;
}

/** PG 实现 */
export function createPgScreenStore(q: { query: typeof query } = { query }): ScreenStore {
  return {
    async getStats(days) {
      const dayCount = Math.min(Math.max(days, 1), 30);

      // 核心指标：单次聚合（资源/平台/领取/收藏/订阅/导流）
      const summaryRes = await q.query<{
        k: string;
        v: string;
      }>(
        `SELECT 'resource_total' AS k, count(*)::text AS v FROM resource
        UNION ALL
        SELECT 'resource_published', count(*)::text FROM resource WHERE status = 'published'
        UNION ALL
        SELECT 'resource_pending', count(*)::text FROM resource WHERE status = 'pending_review'
        UNION ALL
        SELECT 'platform_total', count(*)::text FROM platform
        UNION ALL
        SELECT 'platform_enabled', count(*)::text FROM platform WHERE enabled
        UNION ALL
        SELECT 'claim_count', count(*)::text FROM resource WHERE claim_status = 'claimed'
        UNION ALL
        SELECT 'favorite_count', count(*)::text FROM favorite
        UNION ALL
        SELECT 'subscription_count', count(*)::text FROM subscription WHERE status = 'active'
        UNION ALL
        SELECT 'redirect_count', count(*)::text FROM redirect_audit`,
      );
      const summaryVal: Record<string, number> = {};
      for (const row of summaryRes.rows) summaryVal[row.k] = Number(row.v);
      const summary: ScreenSummary = {
        resourceTotal: summaryVal.resource_total ?? 0,
        resourcePublished: summaryVal.resource_published ?? 0,
        resourcePending: summaryVal.resource_pending ?? 0,
        platformTotal: summaryVal.platform_total ?? 0,
        platformEnabled: summaryVal.platform_enabled ?? 0,
        claimCount: summaryVal.claim_count ?? 0,
        favoriteCount: summaryVal.favorite_count ?? 0,
        subscriptionCount: summaryVal.subscription_count ?? 0,
        redirectCount: summaryVal.redirect_count ?? 0,
      };

      // 近 N 天趋势：以资源/导流/领取按天分组
      const trendRes = await q.query<{
        d: string;
        resources: string;
        redirects: string;
        claims: string;
      }>(
        `SELECT to_char(d.dt, 'YYYY-MM-DD') AS d,
                COALESCE(r.cnt, 0)::text AS resources,
                COALESCE(a.cnt, 0)::text AS redirects,
                COALESCE(c.cnt, 0)::text AS claims
           FROM (SELECT generate_series(
                     (current_date - make_interval(days => $1::int))::date,
                     current_date,
                     interval '1 day') AS dt) d
           LEFT JOIN (SELECT created_at::date AS dt, count(*) AS cnt
                        FROM resource WHERE created_at >= (current_date - make_interval(days => $1::int))
                        GROUP BY 1) r ON r.dt = d.dt
           LEFT JOIN (SELECT created_at::date AS dt, count(*) AS cnt
                        FROM redirect_audit WHERE created_at >= (current_date - make_interval(days => $1::int))
                        GROUP BY 1) a ON a.dt = d.dt
           LEFT JOIN (SELECT claim_at::date AS dt, count(*) AS cnt
                        FROM resource WHERE claim_at >= (current_date - make_interval(days => $1::int))
                        GROUP BY 1) c ON c.dt = d.dt
          ORDER BY d.dt`,
        [dayCount],
      );
      const trend: TrendPoint[] = trendRes.rows.map((row) => ({
        date: row.d,
        resources: Number(row.resources),
        redirects: Number(row.redirects),
        claims: Number(row.claims),
      }));

      // 平台分布（已发布资源按平台）
      const platformRes = await q.query<{ platform: string; kind: string; count: string }>(
        `SELECT p.name AS platform, p.kind, count(*)::text AS count
           FROM resource r
           JOIN platform p ON p.id = r.platform_id
          WHERE r.status = 'published'
          GROUP BY p.name, p.kind
          ORDER BY count DESC, platform`,
      );
      const platforms: PlatformDist[] = platformRes.rows.map((row) => ({
        platform: row.platform,
        kind: row.kind,
        count: Number(row.count),
      }));

      // 领取方式分布（已发布资源）
      const claimMethodRes = await q.query<{ claim_method: string; count: string }>(
        `SELECT r.claim_method, count(*)::text AS count
           FROM resource r
          WHERE r.status = 'published'
          GROUP BY r.claim_method
          ORDER BY count DESC, claim_method`,
      );
      const claimMethods: ClaimMethodDist[] = claimMethodRes.rows.map((row) => ({
        claim_method: row.claim_method,
        count: Number(row.count),
      }));

      // 标签 TOP（已发布资源）
      const tagRes = await q.query<{ tag: string; count: string }>(
        `SELECT jsonb_array_elements_text(r.tags)::text AS tag, count(*)::text AS count
           FROM resource r
          WHERE r.status = 'published'
          GROUP BY tag
          ORDER BY count DESC, tag
          LIMIT $1`,
        [Math.min(Math.max(days, 5), 30)],
      );
      const tags: TagDist[] = tagRes.rows.map((row) => ({
        tag: row.tag,
        count: Number(row.count),
      }));

      return { summary, trend, platforms, claimMethods, tags };
    },
  };
}
