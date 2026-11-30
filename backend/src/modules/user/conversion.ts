import { query } from '../../db/pool.js';

/**
 * 用户转化数据层（W5 领取/收藏/订阅）
 * 读路径走 UserConversionStore 抽象：PG 实现 + 单测 Fake 实现。
 * 领取记录落 resource 表内嵌字段组（拍板 A-1：一期不建独立领取历史表）。
 */

export interface ClaimRow {
  id: string;
  platform_id: string;
  platform_name: string | null;
  title: string;
  claim_method: string;
  claim_status: string;
  claim_at: Date;
  deadline_at: Date | null;
}

export interface FavoriteRow {
  resource_id: string;
  title: string;
  platform_name: string | null;
  claim_method: string;
  created_at: Date;
}

export interface SubscriptionRow {
  id: string;
  user_id: string;
  plan: string;
  status: string;
  created_at: Date;
}

/** 转化目标：platform:{name} 或 tag:{tag} */
export type SubscriptionTarget = string;

export function isValidSubscriptionTarget(target: string): boolean {
  return /^(platform|tag):[A-Za-z0-9_\-\u4e00-\u9fa5]+$/.test(target);
}

/** 用户转化数据层抽象 */
export interface UserConversionStore {
  /** 领取：幂等更新 resource.claim_*（拍板 A-1），返回是否本次为新领取 */
  claimResource(userId: number, resourceId: number): Promise<{ ok: boolean; alreadyClaimed: boolean }>;
  /** 我的领取记录（claim_status='claimed'，分页） */
  listClaims(userId: number, page: number, pageSize: number): Promise<{ items: ClaimRow[]; total: number }>;
  /** 收藏：幂等插入 */
  addFavorite(userId: number, resourceId: number): Promise<boolean>;
  /** 取消收藏 */
  removeFavorite(userId: number, resourceId: number): Promise<boolean>;
  /** 我的收藏列表 */
  listFavorites(userId: number): Promise<FavoriteRow[]>;
  /** 创建订阅 */
  addSubscription(userId: number, target: SubscriptionTarget): Promise<SubscriptionRow | null>;
  /** 我的订阅列表 */
  listSubscriptions(userId: number): Promise<SubscriptionRow[]>;
  /** 取消订阅 */
  removeSubscription(userId: number, subscriptionId: number): Promise<boolean>;
}

/** PG 实现 */
export function createPgUserConversionStore(
  q: { query: typeof query } = { query },
): UserConversionStore {
  return {
    async claimResource(userId, resourceId) {
      // 幂等：已是本人领取则不重复更新
      const existing = await q.query<{ claim_user_id: string; claim_status: string }>(
        `SELECT claim_user_id, claim_status FROM resource WHERE id = $1`,
        [resourceId],
      );
      if ((existing.rowCount ?? 0) === 0) {
        return { ok: false, alreadyClaimed: false };
      }
      const row = existing.rows[0];
      if (Number(row.claim_user_id) === userId && row.claim_status === 'claimed') {
        return { ok: true, alreadyClaimed: true };
      }
      await q.query(
        `UPDATE resource
            SET claim_user_id = $1, claim_at = now(), claim_status = 'claimed'
          WHERE id = $2`,
        [userId, resourceId],
      );
      return { ok: true, alreadyClaimed: false };
    },

    async listClaims(userId, page, pageSize) {
      const pg = Math.max(page, 1);
      const size = Math.min(Math.max(pageSize, 1), 50);
      const countRes = await q.query<{ total: string }>(
        `SELECT count(*)::text AS total FROM resource
          WHERE claim_user_id = $1 AND claim_status = 'claimed'`,
        [userId],
      );
      const total = Number(countRes.rows[0]?.total ?? '0');
      const res = await q.query<ClaimRow>(
        `SELECT r.id, r.platform_id, p.name AS platform_name, r.title, r.claim_method,
                r.claim_status, r.claim_at, r.deadline_at
           FROM resource r
           LEFT JOIN platform p ON p.id = r.platform_id
          WHERE r.claim_user_id = $1 AND r.claim_status = 'claimed'
          ORDER BY r.claim_at DESC
          LIMIT $2 OFFSET $3`,
        [userId, size, (pg - 1) * size],
      );
      return { items: res.rows, total };
    },

    async addFavorite(userId, resourceId) {
      const res = await q.query(
        `INSERT INTO favorite (user_id, resource_id) VALUES ($1, $2)
         ON CONFLICT (user_id, resource_id) DO NOTHING`,
        [userId, resourceId],
      );
      return (res.rowCount ?? 0) > 0;
    },

    async removeFavorite(userId, resourceId) {
      const res = await q.query(
        `DELETE FROM favorite WHERE user_id = $1 AND resource_id = $2`,
        [userId, resourceId],
      );
      return (res.rowCount ?? 0) > 0;
    },

    async listFavorites(userId) {
      const res = await q.query<FavoriteRow>(
        `SELECT f.resource_id, r.title, p.name AS platform_name, r.claim_method, f.created_at
           FROM favorite f
           JOIN resource r ON r.id = f.resource_id
           LEFT JOIN platform p ON p.id = r.platform_id
          WHERE f.user_id = $1
          ORDER BY f.created_at DESC`,
        [userId],
      );
      return res.rows;
    },

    async addSubscription(userId, target) {
      const res = await q.query<SubscriptionRow>(
        `INSERT INTO subscription (user_id, plan, status, effective_at) VALUES ($1, $2, 'active', now())
         ON CONFLICT (user_id, plan) WHERE status = 'active' DO NOTHING
         RETURNING id, user_id, plan, status, created_at`,
        [userId, target],
      );
      return (res.rowCount ?? 0) > 0 ? res.rows[0] : null;
    },

    async listSubscriptions(userId) {
      const res = await q.query<SubscriptionRow>(
        `SELECT id, user_id, plan, status, created_at
           FROM subscription
          WHERE user_id = $1 AND status = 'active'
          ORDER BY created_at DESC`,
        [userId],
      );
      return res.rows;
    },

    async removeSubscription(userId, subscriptionId) {
      const res = await q.query(
        `DELETE FROM subscription WHERE id = $1 AND user_id = $2`,
        [subscriptionId, userId],
      );
      return (res.rowCount ?? 0) > 0;
    },
  };
}
