import pg from 'pg';
import { loadConfig } from '../config/index.js';

const { Pool } = pg;

/**
 * 数据库连接池（common-kernel，W2 落地）
 * pg.Pool 为惰性连接：实例化时不建连，首次查询才连接，导入本模块无副作用。
 */
const poolConfig = loadConfig().database;

export const pool = new Pool({
  connectionString: poolConfig.url,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

// 空闲连接异常兜底（防止连接被服务端掐断后静默泄漏）
pool.on('error', (err) => {
  console.error('[db] 连接池空闲连接错误', err);
});

/** 统一查询入口 */
export async function query<T extends pg.QueryResultRow>(
  text: string,
  params: readonly unknown[] = [],
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params as unknown[]);
}

/** 优雅关闭（服务退出时调用） */
export async function closePool(): Promise<void> {
  await pool.end();
}
