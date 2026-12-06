/**
 * 逐个触发全网采集任务，记录每个结果。
 * 用法：node scripts/run-collect-batch.mjs [taskId1,taskId2,...]
 * 不带参数则触发全部任务。
 */
const BASE = 'http://127.0.0.1:3300';

async function triggerCollect(taskId) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000); // 单任务最长 3 分钟
  try {
    const res = await fetch(`${BASE}/api/v1/collect/tasks/${taskId}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: controller.signal,
    });
    const data = await res.json();
    return { taskId, httpStatus: res.status, summary: data.summary || data, error: data.error };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const args = process.argv.slice(2);
  let tasks;
  if (args.length > 0) {
    tasks = args.map(Number);
  } else {
    const listRes = await fetch(`${BASE}/api/v1/collect/tasks?limit=100`);
    const listData = await listRes.json();
    tasks = (listData.tasks || []).map((t) => t.id);
  }

  console.log(`共 ${tasks.length} 个采集任务，开始逐个触发...\n`);
  console.log('开始时间:', new Date().toISOString());

  const results = [];
  for (const id of tasks) {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [触发] task ${id}`);
    try {
      const r = await triggerCollect(id);
      const s = r.summary || {};
      console.log(`  → http ${r.httpStatus} | 抓取 ${s.fetched} | 新增 ${s.inserted} | 去重 ${s.duplicated} ${r.error ? '| 错误: ' + r.error : ''}`);
      results.push({ taskId: id, ...r, time: ts });
    } catch (err) {
      console.log(`  → 异常: ${err.message}`);
      results.push({ taskId: id, httpStatus: 0, summary: {}, error: err.message, time: ts });
    }
  }

  console.log('\n===== 采集结果汇总 =====');
  let totalFetched = 0, totalInserted = 0, totalDup = 0;
  for (const r of results) {
    const s = r.summary || {};
    totalFetched += s.fetched || 0;
    totalInserted += s.inserted || 0;
    totalDup += s.duplicated || 0;
  }
  console.log(`总计: 抓取 ${totalFetched} | 新增 ${totalInserted} | 去重 ${totalDup}`);
  console.log('结束时间:', new Date().toISOString());
}

main().catch((err) => {
  console.error('批量采集脚本异常:', err);
  process.exit(1);
});
