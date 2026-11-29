import type { FastifyInstance } from 'fastify';
import { query } from '../../db/pool.js';
import { listChains } from './adapters/registry.js';
import { runCollectTask } from './collector.js';

/**
 * 采集模块（W2：采集框架落地）
 * 路由：任务入队 / 任务列表 / 手动触发 / 适配器自检。
 * 调度器由服务启动层（server.ts）拉起，保证采集持续运行。
 */
export default async function collection(app: FastifyInstance): Promise<void> {
  /** 任务入队：POST /api/v1/collect/tasks { platformId, taskType?, runAt? } */
  app.post<{ Body: { platformId?: number; taskType?: string; runAt?: string } }>(
    '/api/v1/collect/tasks',
    async (req, reply) => {
      const { platformId, taskType, runAt } = req.body ?? {};
      if (platformId === undefined || !Number.isInteger(platformId) || platformId <= 0) {
        return reply.code(400).send({ error: 'platformId 必填且为正整数' });
      }
      const taskTypeValue = taskType === 'increment' ? 'increment' : 'full';
      const res = await query<{
        id: string; platform_id: string; task_type: string; status: string;
        last_run_at: Date | null; next_run_at: Date | null; created_at: Date;
      }>(
        `INSERT INTO collect_task (platform_id, task_type, status, config, next_run_at)
         VALUES ($1, $2, 'idle', '{}'::jsonb, COALESCE($3::timestamptz, now()))
         RETURNING id, platform_id, task_type, status, last_run_at, next_run_at, created_at`,
        [platformId, taskTypeValue, runAt ?? null],
      );
      return { task: res.rows[0] };
    },
  );

  /** 任务列表：GET /api/v1/collect/tasks?limit=20 */
  app.get<{ Querystring: { limit?: string } }>('/api/v1/collect/tasks', async (req) => {
    const limit = Math.min(Math.max(Number(req.query.limit ?? 20) || 20, 1), 100);
    const res = await query<{
      id: string; platform_name: string | null; task_type: string; status: string;
      last_run_at: Date | null; next_run_at: Date | null; created_at: Date;
    }>(
      `SELECT t.id, t.task_type, t.status, t.last_run_at, t.next_run_at, t.created_at,
              p.name AS platform_name
         FROM collect_task t
         LEFT JOIN platform p ON p.id = t.platform_id
        ORDER BY t.id DESC
        LIMIT $1`,
      [limit],
    );
    return { tasks: res.rows };
  });

  /** 手动触发：POST /api/v1/collect/tasks/:id/run（运维补采入口，亦用于联调） */
  app.post<{ Params: { id: string } }>('/api/v1/collect/tasks/:id/run', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '任务 id 非法' });
    }
    try {
      const summary = await runCollectTask(id, app.log);
      return { summary };
    } catch (err) {
      return reply.code(500).send({ error: `采集执行失败：${(err as Error).message}` });
    }
  });

  /** 采集链自检：GET /api/v1/collect/adapters（W3：展示注册链与层级） */
  app.get('/api/v1/collect/adapters', async () => ({
    chains: listChains(),
    defaultChain: ['L1(接口直采)', 'L2(cheerio 结构化)', 'L3(Playwright 渲染兜底)'],
  }));
}
