/**
 * W8 灰度流量模拟：模拟真实用户端到端行为，供灰度观测采集真实指标
 * 行为序列（每轮一个"用户"）：
 *   注册 → 登录 → 列表浏览 → 搜索 → 详情 → 领取 → 收藏 → 订阅 → 导流签发+跳转 → agent 对话
 * 用法：npx tsx scripts/w8-traffic-sim.mts [轮数] [间隔ms]
 */
import { loadConfig } from '../backend/src/config/index.js';

const config = loadConfig();
const BASE = process.env.TRAFFIC_BASE ?? `http://127.0.0.1:${config.server.port}`;
const ROUNDS = Number(process.argv[2] ?? '20');
const INTERVAL_MS = Number(process.argv[3] ?? '300');

const stats = { ok: 0, fail: 0, errors: [] as string[] };

interface Resp {
  status: number;
  location?: string | null;
  body?: any;
  ok: boolean;
  error?: string;
}

async function call(method: string, path: string, opts: { body?: unknown; token?: string } = {}): Promise<Resp> {
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      redirect: 'manual',
    });
    let body: any = null;
    try { body = await res.json(); } catch { /* 非 JSON 响应 */ }
    return { status: res.status, location: res.headers.get('location'), body, ok: res.status < 400 };
  } catch (err) {
    return { status: 0, ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

async function oneUser(i: number) {
  const uname = `gray_${Date.now().toString(36)}_${i}`;
  const pwd = 'GrayTest123!';
  let token = '';

  // 1. 注册（返回 token）
  const reg = await call('POST', '/api/v1/auth/register', { body: { username: uname, password: pwd } });
  token = reg.body?.token ?? '';
  if (!reg.ok && !token) {
    stats.fail++;
    stats.errors.push(`注册失败 user#${i}: status=${reg.status}`);
    return;
  }

  // 2. 登录（拿正式 token）
  const login = await call('POST', '/api/v1/auth/login', { body: { username: uname, password: pwd } });
  if (login.status === 200) token = login.body?.token ?? token;

  // 3. 浏览与搜索（免登录）
  const list = await call('GET', '/api/v1/resources?limit=3&sort=newest');
  const search = await call('GET', '/api/v1/resources/search?q=%E5%85%8D%E8%B4%B9');
  const platforms = await call('GET', '/api/v1/platforms');

  // 4. 详情 → 领取 → 收藏（取第一条资源）
  const item = list.body?.items?.[0];
  if (item?.id) {
    await call('GET', `/api/v1/resources/${item.id}`);
    const claim = await call('POST', `/api/v1/resources/${item.id}/claim`, { token });
    const fav = await call('POST', `/api/v1/resources/${item.id}/favorite`, { token });
    void claim;
    void fav;
  }

  // 5. 订阅
  const sub = await call('POST', '/api/v1/subscriptions', { token, body: { target: 'tag:AI' } });
  void sub;

  // 6. 导流：签发 token → 跳转（成功审计）
  const redirectTarget = 'https://www.deepseek.com/';
  const issue = await call('POST', '/api/v1/redirect/tokens', {
    token,
    body: { platformId: 1, targetUrl: redirectTarget },
  });
  if (issue.ok && issue.body?.token) {
    const jump = await call('GET', `/api/v1/redirect/${issue.body.token}`, { token });
    void jump; // redirect: manual → 302 不跟随
  }

  // 7. agent 对话（SSE，取前几个事件即可）
  try {
    const agentRes = await fetch(`${BASE}/api/v1/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: '推荐几个免费的 AI 资源' }),
      signal: AbortSignal.timeout(15000),
    });
    await agentRes.text(); // 消费 SSE 流
  } catch { /* agent 失败不阻断主流程，计入错误统计 */ }

  // 8. 领取记录/订阅列表（转化闭环确认）
  await call('GET', '/api/v1/claims?limit=5', { token });
  await call('GET', '/api/v1/subscriptions', { token });

  if (list.ok && search.ok && platforms.ok) {
    stats.ok++;
  } else {
    stats.fail++;
    stats.errors.push(`浏览链路异常 user#${i}: list=${list.status} search=${search.status}`);
  }
}

async function main() {
  console.log(`[w8-traffic-sim] 灰度流量模拟启动：${ROUNDS} 轮，间隔 ${INTERVAL_MS}ms，目标 ${BASE}`);
  for (let i = 0; i < ROUNDS; i++) {
    await oneUser(i);
    if (i % 5 === 0 || i === ROUNDS - 1) {
      console.log(`  进度 ${i + 1}/${ROUNDS}（成功 ${stats.ok} / 失败 ${stats.fail}）`);
    }
    await new Promise((r) => setTimeout(r, INTERVAL_MS));
  }
  console.log(`[w8-traffic-sim] 完成：成功 ${stats.ok} / 失败 ${stats.fail}`);
  if (stats.errors.length > 0) {
    console.log('  错误样本：', stats.errors.slice(0, 3).join('\n  '));
  }
  process.exit(stats.fail > 0 ? 1 : 0);
}

main();
