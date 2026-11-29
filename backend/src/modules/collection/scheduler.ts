import type { FastifyBaseLogger } from 'fastify';
import { loadConfig } from '../../config/index.js';
import { query } from '../../db/pool.js';
import { runCollectTask } from './collector.js';

/**
 * 采集调度器（W2）
 * 轻量轮询：按配置间隔扫描到期任务（status idle/success 且 next_run_at 到期），串行执行。
 * 一期单实例内循环即可；多实例部署时替换为分布式锁/任务队列（W3+ 随环境落地）。
 * 失败任务不在此自动重跑——按拍板 C-5 置为 failed 等待人工补采。
 */

export type SchedulerHandle = ReturnType<typeof setInterval>;

/** 启动调度循环（服务启动时调用一次） */
export function startScheduler(logger: FastifyBaseLogger): SchedulerHandle {
  const intervalMs = loadConfig().collect.schedulerIntervalMs;
  const timer = setInterval(() => {
    void tick(logger).catch((err) => {
      logger.error({ err }, '采集调度轮询异常，跳过本轮');
    });
  }, intervalMs);
  // 不阻塞进程退出
  timer.unref();
  logger.info({ intervalMs }, '采集调度器已启动');
  return timer;
}

/** 停止调度循环（优雅退出时调用） */
export function stopScheduler(handle: SchedulerHandle): void {
  clearInterval(handle);
}

async function tick(logger: FastifyBaseLogger): Promise<void> {
  const due = await query<{ id: string }>(
    `SELECT id FROM collect_task
      WHERE status IN ('idle', 'success')
        AND (next_run_at IS NULL OR next_run_at <= now())
      ORDER BY id
      LIMIT 1`,
  );
  if (due.rowCount === 0) return;
  const taskId = due.rows[0].id;
  logger.info({ taskId }, '调度器触发采集任务');
  try {
    await runCollectTask(taskId, logger);
  } catch (err) {
    // runCollectTask 内部已落日志与告警，此处仅记录调度侧异常
    logger.error({ taskId, err }, '调度任务执行失败');
  }
}
