import { query } from '../../db/pool.js';

/**
 * 导流数据层（W4 导流中间层）
 * 读路径走 RedirectStore 抽象：PG 实现 + 单测 Fake 实现。
 * 写路径：每次跳转落 redirect_audit（按月分区表），并统计当日额度（拍板 A-5：20 次/日）。
 */

export interface PlatformRef {
  id: number;
  name: string;
  base_url: string | null;
  enabled: boolean;
}

export interface AuditRow {
  id: string;
  token: string;
  user_id: number | null;
  client_ip: string | null;
  target_url: string;
  platform_id: number | null;
  status: string;
  created_at: Date;
}

/** 导流数据层抽象 */
export interface RedirectStore {
  /** 查平台（校验平台存在且启用、目标地址与平台同域） */
  getPlatform(platformId: number): Promise<PlatformRef | null>;
  /** 统计当日已导流次数（按 user_id 或 client_ip 维度，拍板 A-5） */
  countTodayRedirects(dimension: { userId: number | null; clientIp: string }, since: Date): Promise<number>;
  /** 审计落账 */
  writeAudit(row: {
    token: string;
    userId: number | null;
    clientIp: string | null;
    targetUrl: string;
    platformId: number | null;
    status: 'success' | 'failed';
  }): Promise<void>;
  /** 审计列表（后台/运营排查） */
  listAudits(limit: number): Promise<AuditRow[]>;
}

/** PG 实现 */
export function createPgRedirectStore(q: { query: typeof query } = { query }): RedirectStore {
  return {
    async getPlatform(platformId) {
      const res = await q.query<PlatformRef>(
        'SELECT id, name, base_url, enabled FROM platform WHERE id = $1',
        [platformId],
      );
      return (res.rowCount ?? 0) > 0 ? res.rows[0] : null;
    },

    async countTodayRedirects(dimension, since) {
      const res = await q.query<{ count: string }>(
        `SELECT count(*)::text AS count
           FROM redirect_audit
          WHERE created_at >= $1
            AND (
              ($2::bigint IS NOT NULL AND user_id = $2)
              OR ($2::bigint IS NULL AND client_ip = $3)
            )`,
        [since, dimension.userId, dimension.clientIp],
      );
      return Number(res.rows[0]?.count ?? '0');
    },

    async writeAudit(row) {
      await q.query(
        `INSERT INTO redirect_audit (token, user_id, client_ip, target_url, platform_id, status)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [row.token, row.userId, row.clientIp, row.targetUrl, row.platformId, row.status],
      );
    },

    async listAudits(limit) {
      const res = await q.query<AuditRow>(
        `SELECT id, token, user_id, client_ip, target_url, platform_id, status, created_at
           FROM redirect_audit
          ORDER BY created_at DESC, id DESC
          LIMIT $1`,
        [Math.min(Math.max(limit, 1), 100)],
      );
      return res.rows;
    },
  };
}
