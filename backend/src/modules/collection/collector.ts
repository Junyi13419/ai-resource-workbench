import type { FastifyBaseLogger } from 'fastify';
import { loadConfig } from '../../config/index.js';
import { query } from '../../db/pool.js';
import { RetryExhaustedError, withRetry } from '../../common/retry.js';
import { computeResourceFingerprint, computeSourceFingerprint } from '../../common/fingerprint.js';
import { resolveAdapter } from './adapters/registry.js';
import { createFallbackAdapter } from './adapters/fallback.js';
import type { PlatformAdapter, RawResourceItem } from './adapters/types.js';

/**
 * 采集器（W2 采集框架核心，W3 接入三级兜底链）
 * 流程：认领任务 → 解析平台采集链（显式注册链优先，默认 L1→L2→L3 兜底链）
 *      → 采集（拍板 C-5：3 次重试、指数退避 1min/5min/30min）
 *      → 指纹去重入库（status=pending_review，一期纯人工初审，拍板 C-3）
 *      → 落采集日志 → 任务收尾。
 * 重试耗尽转告警（alert）并置任务 failed、next_run_at 置空，等待人工补采（拍板 C-5 失败队列）。
 * 数据层读写经 CollectStore 抽象注入，便于单测（FakeStore）与后续换存储。
 */

export interface PlatformRef {
  name: string;
  config: Record<string, unknown>;
}

export interface ClaimedTask {
  id: string;
  platform_id: string;
  task_type: string;
  config: Record<string, unknown>;
}

export interface NewResourceRow {
  fingerprint: string;
  platformId: string;
  title: string;
  sourceUrl: string;
  sourceFingerprint: string;
  tags: string[];
  payload: Record<string, unknown>;
}

export interface LogRow {
  taskId: string;
  platformId: string;
  status: 'success' | 'failed';
  attempt: number;
  message: string;
  payload: Record<string, unknown>;
}

/** 采集数据层抽象（PG 实现 + 单测 Fake 实现） */
export interface CollectStore {
  /** 认领任务：仅当状态非 running 且到期时置 running 并返回，否则返回 null */
  claimTask(taskId: string): Promise<ClaimedTask | null>;
  /** 查平台名称与采集配置（链解析依据） */
  getPlatform(platformId: string): Promise<PlatformRef | null>;
  /** 按指纹查已有资源 id（去重键） */
  findResourceByFingerprint(fingerprint: string): Promise<string | null>;
  /** 新资源入库（status/data_status 等由表默认值兜底为 pending_review/fresh） */
  insertResource(row: NewResourceRow): Promise<void>;
  /** 已存在资源刷新 last_seen_at */
  touchResource(resourceId: string): Promise<void>;
  /** 写采集日志 */
  writeLog(row: LogRow): Promise<void>;
  /** 任务收尾：状态 + 下次运行时间（成功按 T+1 全量校准排 24h，拍板 C-2） */
  markTaskFinished(taskId: string, status: 'success' | 'failed', nextRunAt: Date | null): Promise<void>;
}

/** PG 实现 */
export function createPgCollectStore(q: { query: typeof query } = { query }): CollectStore {
  return {
    async claimTask(taskId) {
      const res = await q.query<ClaimedTask>(
        `UPDATE collect_task
            SET status = 'running', last_run_at = now(), updated_at = now()
          WHERE id = $1
            AND status <> 'running'
            AND (next_run_at IS NULL OR next_run_at <= now())
          RETURNING id, platform_id, task_type, config`,
        [taskId],
      );
      return (res.rowCount ?? 0) > 0 ? res.rows[0] : null;
    },

    async getPlatform(platformId) {
      const res = await q.query<{ name: string; config: Record<string, unknown> }>(
        'SELECT name, config FROM platform WHERE id = $1',
        [platformId],
      );
      return (res.rowCount ?? 0) > 0 ? res.rows[0] : null;
    },

    async findResourceByFingerprint(fingerprint) {
      const res = await q.query<{ id: string }>(
        'SELECT id FROM resource WHERE fingerprint = $1',
        [fingerprint],
      );
      return (res.rowCount ?? 0) > 0 ? res.rows[0].id : null;
    },

    async insertResource(row) {
      await q.query(
        `INSERT INTO resource (fingerprint, platform_id, title, source_url, source_fingerprint, tags, payload)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [row.fingerprint, row.platformId, row.title, row.sourceUrl, row.sourceFingerprint, JSON.stringify(row.tags), row.payload],
      );
    },

    async touchResource(resourceId) {
      await q.query('UPDATE resource SET last_seen_at = now(), updated_at = now() WHERE id = $1', [resourceId]);
    },

    async writeLog(row) {
      await q.query(
        `INSERT INTO collect_log (task_id, platform_id, status, attempt, message, payload, started_at, finished_at)
         VALUES ($1, $2, $3, $4, $5, $6, now(), now())`,
        [row.taskId, row.platformId, row.status, row.attempt, row.message, row.payload],
      );
    },

    async markTaskFinished(taskId, status, nextRunAt) {
      await q.query(
        'UPDATE collect_task SET status = $2, next_run_at = $3, updated_at = now() WHERE id = $1',
        [taskId, status, nextRunAt],
      );
    },
  };
}

export interface RunCollectDeps {
  /** 数据层注入（默认 PG） */
  store?: CollectStore;
  /** 适配器/链覆盖（测试用）；缺省按平台配置解析三级兜底链 */
  adapterOverride?: PlatformAdapter | PlatformAdapter[];
  /** 告警钩子（生产为日志告警，拍板 C-5：重试耗尽转告警） */
  alert?: (message: string, err: unknown) => void;
  /** 重试参数注入（默认取配置拍板 C-5） */
  retry?: { retries: number; backoffDelaysMs: number[]; sleep?: (ms: number) => Promise<void> };
}

export interface CollectSummary {
  fetched: number;
  inserted: number;
  duplicated: number;
}

/** 执行一次采集任务（路由手动触发与调度器共用） */
export async function runCollectTask(
  taskId: string | number,
  logger: FastifyBaseLogger,
  deps: RunCollectDeps = {},
): Promise<CollectSummary> {
  const store = deps.store ?? createPgCollectStore();
  const cfg = loadConfig().collect;
  const retry = deps.retry ?? { retries: cfg.retryTimes, backoffDelaysMs: cfg.backoffDelaysMs };
  const alert = deps.alert ?? ((message, err) => logger.error({ err }, message));

  const claimed = await store.claimTask(String(taskId));
  if (!claimed) {
    logger.warn({ taskId }, '任务不存在、已在运行或未到期，跳过');
    return { fetched: 0, inserted: 0, duplicated: 0 };
  }

  const platform = await store.getPlatform(claimed.platform_id);
  if (!platform) {
    await failTask(store, claimed.id, claimed.platform_id, '平台不存在', alert, logger);
    return { fetched: 0, inserted: 0, duplicated: 0 };
  }

  const adapter = deps.adapterOverride
    ? createFallbackAdapter(platform.name, Array.isArray(deps.adapterOverride) ? deps.adapterOverride : [deps.adapterOverride])
    : resolveAdapter(platform.name, platform.config);
  if (!adapter) {
    await failTask(
      store,
      claimed.id,
      claimed.platform_id,
      `平台「${platform.name}」未配置采集链（platform.config.collect 缺 listUrl）`,
      alert,
      logger,
    );
    return { fetched: 0, inserted: 0, duplicated: 0 };
  }

  let items: RawResourceItem[];
  try {
    items = await withRetry(
      (attempt) => adapter.collect({
        taskType: claimed.task_type === 'increment' ? 'increment' : 'full',
        requestTimeoutMs: cfg.requestTimeoutMs,
      }),
      {
        retries: retry.retries,
        backoffDelaysMs: retry.backoffDelaysMs,
        sleep: retry.sleep,
        onRetry: (err, failedAttempt, nextDelayMs) =>
          logger.warn(
            { taskId: claimed.id, platform: platform.name, failedAttempt, nextDelayMs },
            `采集第 ${failedAttempt} 次失败，${Math.round(nextDelayMs / 1000)}s 后重试：${String(err)}`,
          ),
      },
    );
  } catch (err) {
    // 拍板 C-5：重试耗尽转告警，写失败队列（任务置 failed、清空下次运行时间，等待人工补采）
    const message = err instanceof RetryExhaustedError ? err.message : String(err);
    await failTask(store, claimed.id, claimed.platform_id, message, alert, logger);
    throw err;
  }

  let inserted = 0;
  let duplicated = 0;
  for (const item of items) {
    if (!item.sourceUrl || !item.title) {
      logger.warn({ taskId: claimed.id }, '条目缺少 sourceUrl/title，跳过');
      continue;
    }
    const fingerprint = computeResourceFingerprint(platform.name, item.sourceUrl, item.deadlineIso ?? '');
    const existing = await store.findResourceByFingerprint(fingerprint);
    if (existing) {
      duplicated++;
      await store.touchResource(existing);
      continue;
    }
    await store.insertResource({
      fingerprint,
      platformId: claimed.platform_id,
      title: item.title,
      sourceUrl: item.sourceUrl,
      sourceFingerprint: computeSourceFingerprint(item.sourceUrl, item.contentHash ?? ''),
      tags: item.tags ?? [],
      payload: item.payload ?? {},
    });
    inserted++;
  }

  const summary: CollectSummary = { fetched: items.length, inserted, duplicated };
  await store.writeLog({
    taskId: claimed.id,
    platformId: claimed.platform_id,
    status: 'success',
    attempt: retry.retries + 1,
    message: `采集完成：抓取 ${summary.fetched} 条，新增 ${summary.inserted} 条，去重 ${summary.duplicated} 条`,
    payload: { ...summary, platform: platform.name, taskType: claimed.task_type },
  });
  // 拍板 C-2：T+1 全量校准，成功任务 24h 后再次运行
  await store.markTaskFinished(claimed.id, 'success', new Date(Date.now() + 24 * 3600 * 1000));
  logger.info({ taskId: claimed.id, ...summary }, '采集任务完成');
  return summary;
}

async function failTask(
  store: CollectStore,
  taskId: string,
  platformId: string,
  message: string,
  alert: (message: string, err: unknown) => void,
  logger: FastifyBaseLogger,
): Promise<void> {
  const err = new Error(message);
  alert(`采集任务失败（task ${taskId}）：${message}`, err);
  await store.writeLog({
    taskId,
    platformId,
    status: 'failed',
    attempt: loadConfig().collect.retryTimes + 1,
    message,
    payload: {},
  });
  // 失败不自动重跑：next_run_at 置空，等待人工补采（拍板 C-5）
  await store.markTaskFinished(taskId, 'failed', null);
  logger.error({ taskId }, message);
}
