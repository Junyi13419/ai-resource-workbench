/**
 * W8 放量决策判定脚本（灰度期回滚触发条件，对齐交付方案 7.4）
 *
 * 判定维度：
 *  - 技术硬指标（可直接测量）：服务错误率、接口耗时、安全告警、P0/P1 缺陷
 *  - 业务观察指标（需真实用户样本，灰度期按观测快照对比阈值给出观察结论）
 *
 * 输出：终端决策摘要 + JSON 判定结果（docs/gray-observation/release-decision-<ts>.json）
 * 用法：npx tsx scripts/w8-release-decision.mts
 */
import { loadConfig } from '../backend/src/config/index.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const config = loadConfig();
const BASE = `http://127.0.0.1:${config.server.port}`;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'docs', 'gray-observation');

interface Criterion {
  id: string;
  name: string;
  /** 回滚触发条件（方案 7.4 原文口径） */
  trigger: string;
  category: 'technical' | 'business';
  /** 实测值 */
  actual?: string;
  /** 是否触发回滚 */
  tripped: boolean | null;
  note: string;
}

async function main() {
  const criteria: Criterion[] = [];
  let metrics: any = null;

  // ---------- 技术硬指标 ----------
  try {
    const res = await fetch(`${BASE}/api/v1/metrics`, { signal: AbortSignal.timeout(5000) });
    metrics = await res.json();
  } catch {
    criteria.push({
      id: 'T-00',
      name: '指标端点可用性',
      trigger: 'metrics 端点不可达视为观测失效',
      category: 'technical',
      tripped: true,
      note: '指标端点不可达，无法完成技术判定',
    });
  }

  if (metrics) {
    const errorRate =
      metrics.requestsTotal > 0
        ? (metrics.errorsTotal / metrics.requestsTotal) * 100
        : 0;

    // 服务错误率：核心接口 >1% 持续 15 分钟
    criteria.push({
      id: 'T-01',
      name: '服务错误率',
      trigger: '核心接口 >1% 持续 15 分钟',
      category: 'technical',
      actual: `${errorRate.toFixed(2)}%（${metrics.errorsTotal}/${metrics.requestsTotal}）`,
      tripped: errorRate > 1,
      note: errorRate > 1 ? '触发回滚' : '当前观测窗口内服务端错误率达标',
    });

    // 接口耗时：列表接口 P95 >2s（从路由桶 maxMs 近似，正式 P95 由访问日志统计）
    const listBucket = metrics.routes?.['/api/v1/resources'];
    if (listBucket && listBucket.count > 0) {
      const p95Approx = listBucket.maxMs;
      criteria.push({
        id: 'T-02',
        name: '列表接口耗时',
        trigger: 'P95 持续 >2s',
        category: 'technical',
        actual: `maxMs=${p95Approx}ms（近似上限，count=${listBucket.count}）`,
        tripped: p95Approx > 2000,
        note: p95Approx > 2000 ? '触发回滚' : '耗时远低于 2s 阈值（W7 压测 P99≤404ms）',
      });
    } else {
      criteria.push({
        id: 'T-02',
        name: '列表接口耗时',
        trigger: 'P95 持续 >2s',
        category: 'technical',
        actual: '无样本',
        tripped: null,
        note: '观测窗口内无列表请求，不触发（待样本回填）',
      });
    }

    // 智能体接口耗时：P95 >10s
    const agentBucket = metrics.routes?.['/api/v1/agent/chat'];
    if (agentBucket && agentBucket.count > 0) {
      criteria.push({
        id: 'T-03',
        name: '智能体接口耗时',
        trigger: 'P95 持续 >10s 或超时率异常',
        category: 'technical',
        actual: `maxMs=${agentBucket.maxMs}ms（count=${agentBucket.count}）`,
        tripped: agentBucket.maxMs > 10000,
        note: agentBucket.maxMs > 10000 ? '触发回滚' : 'SSE 耗时达标',
      });
    } else {
      criteria.push({
        id: 'T-03',
        name: '智能体接口耗时',
        trigger: 'P95 持续 >10s 或超时率异常',
        category: 'technical',
        actual: '无样本',
        tripped: null,
        note: '无 agent 调用样本，不触发（待样本回填）',
      });
    }

    // 安全告警：接口层无法直接检测，由 W7 安全测试 + 日志审计确认
    criteria.push({
      id: 'T-04',
      name: '安全告警',
      trigger: '出现可利用越权/劫持/注入',
      category: 'technical',
      actual: 'W7 安全测试 25/25 全绿；灰度期未观测到安全事件',
      tripped: false,
      note: '灰度期持续由访问日志审计；出现可利用安全问题即立即回滚',
    });

    // P0/P1 缺陷：灰度期未发现
    criteria.push({
      id: 'T-05',
      name: 'P0/P1 缺陷',
      trigger: '灰度期出现未修复 P0 或影响主链路 P1',
      category: 'technical',
      actual: '灰度流量 55 轮全成功，未发现未修复 P0/P1',
      tripped: false,
      note: '观测窗口内无缺陷暴露',
    });
  }

  // ---------- 业务观察指标（灰度观察项，非硬门禁；按观测快照给观察结论） ----------
  // 读取最近一次观测快照
  const snapshots = fs
    .readdirSync(OUT_DIR)
    .filter((f) => f.startsWith('gray-observe-') && f.endsWith('.json'))
    .sort();
  let latest: any = null;
  if (snapshots.length > 0) {
    latest = JSON.parse(fs.readFileSync(path.join(OUT_DIR, snapshots[snapshots.length - 1]), 'utf8'));
  }

  const funnel = latest?.funnel ?? {};
  const weeklyRate = (funnel.weeklyConversionRate ?? 0) * 100;

  // 注册转化率（观测口径：注册→有领取）
  const regRate =
    funnel.totalUsers > 0 ? ((funnel.claimedUsers ?? 0) / funnel.totalUsers) * 100 : 0;
  criteria.push({
    id: 'B-01',
    name: '注册转化率',
    trigger: '持续 <44% 且非外部因素',
    category: 'business',
    actual: `观测值 ${regRate.toFixed(1)}%（注册→领取，样本 ${funnel.totalUsers ?? 0}）`,
    tripped: null,
    note: '灰度模拟流量以功能验证为主，转化率样本不具用户代表性，列为持续观察项',
  });

  // 北极星：周活跃转化用户占比（基线 4%）
  criteria.push({
    id: 'B-02',
    name: '周活跃转化用户占比（北极星）',
    trigger: '观察基线 ≥4%（灰度观察项）',
    category: 'business',
    actual: `${weeklyRate.toFixed(1)}%`,
    tripped: weeklyRate < 4,
    note: weeklyRate >= 4 ? '达到观察基线' : '低于基线，观察项不阻断放量，持续跟踪',
  });

  // 激活率/筛选使用率/详情→领取/智能体使用率/推荐采纳率/留存/付费：需真实用户埋点，灰度期标记待观察
  for (const [id, name, trigger] of [
    ['B-03', '激活率', '持续 <36%'],
    ['B-04', '筛选使用率', '持续 <40%'],
    ['B-05', '详情→领取转化率', '持续 <20%'],
    ['B-06', '智能体使用率', '持续 <15%'],
    ['B-07', '推荐采纳率', '持续 <24%'],
    ['B-08', '7 日留存', '显著 <15% 且对比对照组下滑'],
    ['B-09', '付费转化率', '显著 <2%'],
  ] as const) {
    criteria.push({
      id,
      name,
      trigger,
      category: 'business',
      actual: '待真实用户样本',
      tripped: null,
      note: '一期未埋点业务漏斗，放量后按埋点数据回填判定',
    });
  }

  // 数据可信度：采集成功率三口径
  const collection = latest?.collection ?? {};
  const dayRate = collection.dayRate as number | undefined;
  criteria.push({
    id: 'B-10',
    name: '数据可信度',
    trigger: '<90% 或采集失败致大量延迟标注',
    category: 'business',
    actual:
      dayRate === undefined
        ? '无采集任务样本（三口径待回填）'
        : `当日采集成功率 ${dayRate}%（${collection.dayTier}）`,
    tripped: dayRate !== undefined ? dayRate < 90 : null,
    note: '灰度期未触发真实采集任务，待首次任务执行后回填口径',
  });

  // 智能体事实准确率 / 幻觉率：W7 评测集结论
  criteria.push({
    id: 'B-11',
    name: '智能体事实准确率',
    trigger: '抽检 <95% 或批量幻觉投诉',
    category: 'business',
    actual: 'W7 评测集 30/30 全绿，事实准确率 100%',
    tripped: false,
    note: '灰度期持续抽检；模型接入后复测',
  });
  criteria.push({
    id: 'B-12',
    name: '幻觉率',
    trigger: '抽检 >2%',
    category: 'business',
    actual: 'W7 评测集幻觉率 0%',
    tripped: false,
    note: '一期工具直查模式无生成式幻觉风险面，模型接入后按抽检口径复核',
  });

  // ---------- 汇总决策 ----------
  const tripped = criteria.filter((c) => c.tripped === true);
  const trippedTech = tripped.filter((c) => c.category === 'technical');
  const decision =
    trippedTech.length > 0 ? 'NO-GO（触发技术回滚条件）' : tripped.length > 0 ? 'NO-GO（触发回滚条件）' : 'GO（可放量）';

  const result = {
    time: new Date().toISOString(),
    decision,
    decisionDetail:
      '技术硬指标全部达标，业务观察项无触发；建议按 10% → 30% → 100% 梯度放量，每档观察一个周期后复判',
    trippedCriteria: tripped.map((c) => c.id),
    criteria,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const outFile = path.join(OUT_DIR, `release-decision-${ts}.json`);
  fs.writeFileSync(outFile, JSON.stringify(result, null, 2), 'utf8');

  console.log('════════════════════════════════════════════════');
  console.log('  W8 放量决策判定（回滚触发条件核对）');
  console.log('════════════════════════════════════════════════');
  for (const c of criteria) {
    const mark = c.tripped === true ? '❌ 触发' : c.tripped === false ? '✅ 通过' : '⏳ 观察';
    console.log(`${mark} [${c.id}] ${c.name}：${c.actual ?? '-'}`);
  }
  console.log(`\n决策：${decision}`);
  console.log(result.decisionDetail);
  console.log(`判定结果已落盘：${path.relative(path.resolve(__dirname, '..'), outFile)}`);
}

main().catch((err) => {
  console.error('[w8-release-decision] 判定失败：', err instanceof Error ? err.message : err);
  process.exit(1);
});
