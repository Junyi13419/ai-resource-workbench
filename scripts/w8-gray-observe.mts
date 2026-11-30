/**
 * W8 灰度观测采集脚本
 *
 * 观测面（对齐交付方案灰度观测章节）：
 *  1. 转化漏斗：注册用户 → 有领取的用户 → 有导流的用户 → 周活跃转化用户占比（北极星）
 *  2. AI 指标：agent 调用量 / 错误量（来自可观测性 metrics 端点）
 *  3. 采集成功率三口径：当日 / 近 24h 成功口径（目标≥95% / 告警<80% / 灰度观察<90%）
 *  4. 导流审计：success/failed 分布、日额度 429 计数、平台维度 Top
 *
 * 输出：stdout 人类可读摘要 + JSON 报告文件 docs/gray-observation/gray-observe-<ts>.json
 * 用法：npx tsx scripts/w8-gray-observe.mts [--json]
 */
import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
loadDotenv({ path: path.resolve(import.meta.dirname, '..', 'backend', '.env') });

import { loadConfig } from '../backend/src/config/index.js';
import { query } from '../backend/src/db/pool.js';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const config = loadConfig();

/** 统一错误描述：pg 连接中断等场景下 err.message 可能为空，必须兜底输出可诊断信息 */
function describeError(err: unknown): string {
  if (err instanceof Error) {
    const base = err.message || (err as { code?: string }).code || err.name || 'unknown error';
    return `${err.name}: ${base}${err.stack ? `\n${err.stack}` : ''}`;
  }
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}
const METRICS_URL = `http://127.0.0.1:${config.server.port}/api/v1/metrics`;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'docs', 'gray-observation');

/** 采集成功率三口径判定（拍板：目标≥95% / 告警<80% / 灰度观察<90%） */
function classifyRate(rate: number): { tier: string; pass: boolean } {
  if (rate >= 0.95) return { tier: '达标', pass: true };
  if (rate >= 0.90) return { tier: '灰度观察', pass: true };
  if (rate >= 0.80) return { tier: '观察', pass: true };
  return { tier: '告警', pass: false };
}

async function collect() {
  const report: Record<string, unknown> = {};

  // ---------- 1. 转化漏斗 ----------
  const funnel = await query<{ total: string }>(
    `SELECT (SELECT count(*)::text FROM "user") AS total`,
  );
  const totalUsers = Number(funnel.rows[0]?.total ?? 0);

  const claimedUsers = await query<{ c: string }>(
    `SELECT count(DISTINCT claim_user_id)::text AS c FROM resource WHERE claim_user_id IS NOT NULL`,
  );
  const redirectUsers = await query<{ c: string }>(
    `SELECT count(DISTINCT user_id)::text AS c FROM redirect_audit WHERE user_id IS NOT NULL AND status = 'success'`,
  );
  const claimedCount = Number(claimedUsers.rows[0]?.c ?? 0);
  const redirectCount = Number(redirectUsers.rows[0]?.c ?? 0);

  // 周活跃转化用户 = 近 7 天有领取或导流行为的用户
  const weeklyActive = await query<{ c: string }>(
    `SELECT count(DISTINCT u)::text AS c FROM (
       SELECT claim_user_id AS u FROM resource
       WHERE claim_user_id IS NOT NULL AND claim_at >= now() - interval '7 days'
       UNION
       SELECT user_id AS u FROM redirect_audit
       WHERE user_id IS NOT NULL AND status = 'success' AND created_at >= now() - interval '7 days'
     ) t`,
  );
  const weeklyActiveCount = Number(weeklyActive.rows[0]?.c ?? 0);

  report.funnel = {
    totalUsers,
    claimedUsers: claimedCount,
    redirectUsers: redirectCount,
    weeklyActiveConversionUsers: weeklyActiveCount,
    // 北极星：周活跃转化用户占比（假设基线≥4%，灰度观察项）
    weeklyConversionRate: totalUsers > 0 ? Number((weeklyActiveCount / totalUsers).toFixed(4)) : 0,
    weeklyConversionBaseline: 0.04,
    weeklyConversionMet: totalUsers > 0 && weeklyActiveCount / totalUsers >= 0.04,
    note: '转化类指标列为灰度观察项，不作硬门禁（拍板）',
  };

  // ---------- 2. AI 指标（来自可观测性 metrics 快照） ----------
  let metrics: Record<string, unknown> | null = null;
  let metricsError: string | null = null;
  try {
    const res = await fetch(METRICS_URL, { signal: AbortSignal.timeout(5000) });
    metrics = (await res.json()) as Record<string, unknown>;
  } catch (err) {
    metricsError = err instanceof Error ? err.message : String(err);
  }
  if (metrics) {
    const routes = (metrics.routes ?? {}) as Record<string, { count: number; errors: number }>;
    const agentChat = routes['/api/v1/agent/chat'];
    const agentGet = routes['/api/v1/agent'];
    report.agent = {
      chatCalls: agentChat?.count ?? 0,
      chatErrors: agentChat?.errors ?? 0,
      probeCalls: agentGet?.count ?? 0,
      chatErrorRate:
        agentChat && agentChat.count > 0
          ? Number(((agentChat.errors / agentChat.count) * 100).toFixed(2))
          : 0,
      uptimeSec: metrics.uptimeSec,
      totalRequests: metrics.requestsTotal,
      totalErrors: metrics.errorsTotal,
      errorRate:
        metrics.requestsTotal > 0
          ? Number(((metrics.errorsTotal / metrics.requestsTotal) * 100).toFixed(2))
          : 0,
      note: '工具调用率/空结果合规/幻觉率为评测集指标，由 scripts/w7-agent-eval.mts 复测（W7 已 100%）',
    };
    if (metricsError) report.agentNote = metricsError;
  } else {
    report.agent = { error: metricsError ?? 'metrics 端点不可达' };
  }

  // ---------- 3. 采集成功率三口径 ----------
  const collectStats = await query<{ day_total: string; day_success: string; w24_total: string; w24_success: string }>(
    `SELECT
       (SELECT count(*)::text FROM collect_log WHERE created_at >= date_trunc('day', now())) AS day_total,
       (SELECT count(*)::text FROM collect_log WHERE created_at >= date_trunc('day', now()) AND status = 'success') AS day_success,
       (SELECT count(*)::text FROM collect_log WHERE created_at >= now() - interval '24 hours') AS w24_total,
       (SELECT count(*)::text FROM collect_log WHERE created_at >= now() - interval '24 hours' AND status = 'success') AS w24_success`,
  );
  const row = collectStats.rows[0];
  const dayTotal = Number(row?.day_total ?? 0);
  const daySuccess = Number(row?.day_success ?? 0);
  const w24Total = Number(row?.w24_total ?? 0);
  const w24Success = Number(row?.w24_success ?? 0);
  const dayRate = dayTotal > 0 ? daySuccess / dayTotal : 1;
  const w24Rate = w24Total > 0 ? w24Success / w24Total : 1;
  report.collection = {
    dayTotal,
    daySuccess,
    dayRate: Number((dayRate * 100).toFixed(2)),
    dayTier: dayTotal > 0 ? classifyRate(dayRate).tier : '无数据',
    last24hTotal: w24Total,
    last24hSuccess: w24Success,
    last24hRate: Number((w24Rate * 100).toFixed(2)),
    last24hTier: w24Total > 0 ? classifyRate(w24Rate).tier : '无数据',
    thresholds: { target: 95, grayWatch: 90, alert: 80 },
  };

  // ---------- 4. 导流审计 ----------
  const redirectStats = await query<{ success: string; failed: string; total: string }>(
    `SELECT
       count(*) FILTER (WHERE status = 'success')::text AS success,
       count(*) FILTER (WHERE status <> 'success')::text AS failed,
       count(*)::text AS total
     FROM redirect_audit WHERE created_at >= date_trunc('day', now())`,
  );
  const rRow = redirectStats.rows[0];
  const rTotal = Number(rRow?.total ?? 0);
  const rSuccess = Number(rRow?.success ?? 0);
  report.redirect = {
    dayTotal: rTotal,
    daySuccess: rSuccess,
    dayFailed: Number(rRow?.failed ?? 0),
    successRate: rTotal > 0 ? Number(((rSuccess / rTotal) * 100).toFixed(2)) : 100,
  };

  // 平台维度 Top（按成功导流次数）
  const topPlatforms = await query<{ platform_name: string; c: string }>(
    `SELECT p.name AS platform_name, count(*)::text AS c
     FROM redirect_audit ra JOIN platform p ON p.id = ra.platform_id
     WHERE ra.created_at >= date_trunc('day', now()) AND ra.status = 'success'
     GROUP BY p.name ORDER BY count(*) DESC LIMIT 5`,
  );
  report.redirectTopPlatforms = topPlatforms.rows.map((r) => ({ platform: r.platform_name, count: Number(r.c) }));

  // ---------- 汇总判定 ----------
  const collectionAlert =
    report.collection.dayTier === '告警' || report.collection.last24hTier === '告警';
  const agentHealthy = !('error' in (report.agent as object));
  report.summary = {
    collectionAlert,
    agentHealthy,
    observationOnly: '转化类指标为灰度观察项（非硬门禁）；采集成功率三口径达标情况见 collection 字段',
  };

  return report;
}

async function main() {
  const asJson = process.argv.includes('--json');
  const watchIdx = process.argv.indexOf('--watch');
  const watchMinutes = watchIdx >= 0 ? Number(process.argv[watchIdx + 1] ?? '60') : 0;

  const runOnce = async () => {
    const report = await collect();
    const ts = new Date().toISOString().replace(/[:.]/g, '-');

    fs.mkdirSync(OUT_DIR, { recursive: true });
    const outFile = path.join(OUT_DIR, `gray-observe-${ts}.json`);
    fs.writeFileSync(outFile, JSON.stringify(report, null, 2), 'utf8');

    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      const f = report.funnel as Record<string, unknown>;
      const a = report.agent as Record<string, unknown>;
      const c = report.collection as Record<string, unknown>;
      const r = report.redirect as Record<string, unknown>;
      console.log('════════════════════════════════════════════════');
      console.log('  W8 灰度观测快照');
      console.log('════════════════════════════════════════════════');
      console.log(`【转化漏斗】注册 ${f.totalUsers} | 有领取 ${f.claimedUsers} | 有导流 ${f.redirectUsers} | 周活跃转化 ${f.weeklyActiveConversionUsers}（占比 ${((f.weeklyConversionRate as number) * 100).toFixed(1)}%，基线 4%）`);
      if ('error' in a) {
        console.log(`【AI 指标】metrics 不可达：${a.error}`);
      } else {
        console.log(`【AI 指标】agent 调用 ${a.chatCalls} | 错误 ${a.chatErrors}（错误率 ${a.chatErrorRate}%）| 总请求 ${a.totalRequests} | 总错误率 ${a.errorRate}%`);
      }
      console.log(`【采集成功率】当日 ${c.daySuccess}/${c.dayTotal} = ${c.dayRate}%（${c.dayTier}）| 近24h ${c.last24hSuccess}/${c.last24hTotal} = ${c.last24hRate}%（${c.last24hTier}）| 口径 95/90/80`);
      console.log(`【导流审计】当日 成功 ${r.daySuccess} / 失败 ${r.dayFailed} / 共 ${r.dayTotal}（成功率 ${r.successRate}%）`);
      const top = report.redirectTopPlatforms as Array<{ platform: string; count: number }>;
      if (top.length > 0) console.log(`【导流平台 Top】${top.map((t) => `${t.platform}(${t.count})`).join('、')}`);
      console.log(`【汇总】采集告警=${(report.summary as Record<string, unknown>).collectionAlert} | agent 健康=${(report.summary as Record<string, unknown>).agentHealthy}`);
      console.log(`报告已落盘：${path.relative(path.resolve(__dirname, '..'), outFile)}`);
    }
  };

  if (watchMinutes > 0) {
    // 持续观测模式：周期采集，用于灰度观察期
    console.log(`[w8-gray-observe] 持续观测模式启动，周期 ${watchMinutes} 分钟`);
    await runOnce();
    const timer = setInterval(() => {
      runOnce().catch((err) =>
        console.error('[w8-gray-observe] 采集失败：', describeError(err)),
      );
    }, watchMinutes * 60_000);
    process.on('SIGINT', () => { clearInterval(timer); process.exit(0); });
    process.on('SIGTERM', () => { clearInterval(timer); process.exit(0); });
  } else {
    await runOnce();
    await query('SELECT 1'); // 保活连接检查
  }
}

main()
  .then(() => {
    // watch 模式下 main 返回后进程由 setInterval 常驻，不能退出；
    // 仅单次采集模式正常结束进程
    if (!process.argv.includes('--watch')) process.exit(0);
  })
  .catch((err) => {
    console.error('[w8-gray-observe] 采集失败：', describeError(err));
    process.exit(1);
  });
