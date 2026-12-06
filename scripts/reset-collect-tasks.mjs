/**
 * 重置所有采集任务的 next_run_at 为 now()，触发调度器新一轮采集。
 * 用法：node scripts/reset-collect-tasks.mjs
 */
import pg from 'pg';

const { Pool } = pg;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://postgres@127.0.0.1:5432/ai_resource_workbench',
  max: 5,
});

async function main() {
  const res = await pool.query(
    `UPDATE collect_task
        SET next_run_at = now(), updated_at = now()
      WHERE status <> 'running'
        AND (next_run_at IS NULL OR next_run_at > now())
      RETURNING id, platform_id, status`,
  );
  console.log(`已重置 ${res.rowCount} 个采集任务的 next_run_at:`);
  for (const r of res.rows) {
    console.log(`  task ${r.id} | platform ${r.platform_id} | was ${r.status}`);
  }
  await pool.end();
}

main().catch((err) => {
  console.error('重置失败:', err);
  process.exit(1);
});
