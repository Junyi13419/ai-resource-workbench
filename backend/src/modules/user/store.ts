import { query } from '../../db/pool.js';

/**
 * 用户数据层（W4 用户转化）
 * 读路径走 UserStore 抽象：PG 实现 + 单测 Fake 实现。
 */

export interface UserRow {
  id: string;
  username: string;
  email: string | null;
  password_hash: string | null;
  role: string;
}

/** 用户数据层抽象 */
export interface UserStore {
  /** 按用户名查（登录/查重） */
  findByUsername(username: string): Promise<UserRow | null>;
  /** 按 id 查 */
  findById(id: number): Promise<UserRow | null>;
  /** 注册：用户名唯一冲突返回 null */
  createUser(input: { username: string; email?: string | null; passwordHash: string }): Promise<UserRow | null>;
}

/** PG 实现 */
export function createPgUserStore(q: { query: typeof query } = { query }): UserStore {
  return {
    async findByUsername(username) {
      const res = await q.query<UserRow>(
        'SELECT id, username, email, password_hash, role FROM "user" WHERE username = $1',
        [username],
      );
      return (res.rowCount ?? 0) > 0 ? res.rows[0] : null;
    },

    async findById(id) {
      const res = await q.query<UserRow>(
        'SELECT id, username, email, password_hash, role FROM "user" WHERE id = $1',
        [id],
      );
      return (res.rowCount ?? 0) > 0 ? res.rows[0] : null;
    },

    async createUser({ username, email, passwordHash }) {
      const res = await q.query<UserRow>(
        `INSERT INTO "user" (username, email, password_hash)
         VALUES ($1, $2, $3)
         ON CONFLICT (username) DO NOTHING
         RETURNING id, username, email, password_hash, role`,
        [username, email ?? null, passwordHash],
      );
      return (res.rowCount ?? 0) > 0 ? res.rows[0] : null;
    },
  };
}
