// W7 QA 功能验收（P0 用例）——经前端代理端到端跑测
// 覆盖：账号转化 / 浏览筛选 / 详情领取 / 收藏订阅 / 导流跳转 / 采集治理 / 大屏 / 后台 / 智能体
const BASE = 'http://localhost:3001';
const ADMIN_TOKEN = 'w6-admin-smoke';

let pass = 0, fail = 0;
const results: string[] = [];
function check(name: string, ok: boolean, detail = '') {
  if (ok) { pass++; results.push(`  ✅ ${name}${detail ? ' —— ' + detail : ''}`); }
  else { fail++; results.push(`  ❌ ${name}${detail ? ' —— ' + detail : ''}`); }
}
async function req(method: string, path: string, opts: { body?: unknown; headers?: Record<string, string> } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(opts.headers ?? {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  let data: any = null;
  try { data = await res.json(); } catch { /* SSE/empty */ }
  return { status: res.status, data, headers: res.headers };
}

async function main() {
  console.log('== W7 P0 功能验收 ==\n');

  // ---- P0-1 账号转化：注册 → 登录 → me ----
  const uname = `qa_${Date.now().toString(36)}`;
  const reg = await req('POST', '/api/v1/auth/register', { body: { username: uname, password: 'QaTest123!' } });
  check('P0-1a 注册', reg.status === 200 || reg.status === 201, `status=${reg.status}`);
  const userToken = reg.data?.token;
  const login = await req('POST', '/api/v1/auth/login', { body: { username: uname, password: 'QaTest123!' } });
  check('P0-1b 登录', login.status === 200 && !!login.data?.token, `status=${login.status}`);
  const me = await req('GET', '/api/v1/auth/me', { headers: { Authorization: `Bearer ${userToken}` } });
  check('P0-1c 获取当前用户', me.status === 200 && me.data?.user?.username === uname, `username=${me.data?.user?.username}`);
  const badLogin = await req('POST', '/api/v1/auth/login', { body: { username: uname, password: 'WrongPass!' } });
  check('P0-1d 错误密码拒绝', badLogin.status === 401, `status=${badLogin.status}`);

  // ---- P0-2 浏览筛选：列表 / 搜索 / 标签 / 详情 ----
  const list = await req('GET', '/api/v1/resources?page=1&pageSize=10');
  check('P0-2a 资源列表', list.status === 200 && Array.isArray(list.data?.items), `total=${list.data?.total}`);
  const search = await req('GET', '/api/v1/resources?keyword=test&page=1&pageSize=10');
  check('P0-2b 关键词搜索', search.status === 200 && Array.isArray(search.data?.items), `status=${search.status}`);
  const tagList = await req('GET', '/api/v1/resources/tags');
  check('P0-2c 标签云', tagList.status === 200 && Array.isArray(tagList.data?.tags), `tags=${tagList.data?.tags?.length}`);
  const pubList = await req('GET', '/api/v1/resources?status=published&page=1&pageSize=10');
  check('P0-2d 仅已发布过滤', pubList.status === 200 && pubList.data?.items?.every((i: any) => i.status === 'published'), `status=${pubList.status}`);
  const firstId = list.data?.items?.[0]?.id;
  const detail = await req('GET', `/api/v1/resources/${firstId}`);
  check('P0-2e 资源详情', detail.status === 200 && detail.data?.resource?.id == firstId, `id=${detail.data?.resource?.id}`);
  const notFound = await req('GET', '/api/v1/resources/99999999');
  check('P0-2f 不存在资源 404', notFound.status === 404, `status=${notFound.status}`);

  // ---- P0-3 详情领取：领取 → 幂等 → 记录 ----
  const claim = await req('POST', `/api/v1/resources/${firstId}/claim`, { body: {}, headers: { Authorization: `Bearer ${userToken}` } });
  check('P0-3a 领取', claim.status === 200 || claim.status === 201, `status=${claim.status}`);
  const claim2 = await req('POST', `/api/v1/resources/${firstId}/claim`, { body: {}, headers: { Authorization: `Bearer ${userToken}` } });
  check('P0-3b 重复领取幂等', (claim2.status === 200 || claim2.status === 201) && claim2.data?.alreadyClaimed === true, `alreadyClaimed=${claim2.data?.alreadyClaimed}`);
  const claims = await req('GET', '/api/v1/claims?page=1&pageSize=10', { headers: { Authorization: `Bearer ${userToken}` } });
  check('P0-3c 领取记录', claims.status === 200 && claims.data?.total >= 1, `total=${claims.data?.total}`);

  // ---- P0-4 收藏 / 订阅 ----
  const fav = await req('POST', `/api/v1/resources/${firstId}/favorite`, { body: {}, headers: { Authorization: `Bearer ${userToken}` } });
  check('P0-4a 收藏', fav.status === 200 || fav.status === 201, `status=${fav.status}`);
  const favs = await req('GET', '/api/v1/favorites', { headers: { Authorization: `Bearer ${userToken}` } });
  check('P0-4b 收藏列表', favs.status === 200 && Array.isArray(favs.data?.items), `count=${favs.data?.items?.length}`);
  const sub = await req('POST', '/api/v1/subscriptions', { body: { target: 'platform:deepseek' }, headers: { Authorization: `Bearer ${userToken}` } });
  check('P0-4c 订阅平台', sub.status === 200 || sub.status === 201, `status=${sub.status}`);
  const sub2 = await req('POST', '/api/v1/subscriptions', { body: { target: 'platform:deepseek' }, headers: { Authorization: `Bearer ${userToken}` } });
  check('P0-4d 重复订阅幂等', (sub2.status === 200 || sub2.status === 201) && sub2.data?.duplicated === true, `duplicated=${sub2.data?.duplicated}`);
  const badSub = await req('POST', '/api/v1/subscriptions', { body: { target: 'evil:../../etc' }, headers: { Authorization: `Bearer ${userToken}` } });
  check('P0-4e 非法订阅 target 400', badSub.status === 400, `status=${badSub.status}`);
  const subs = await req('GET', '/api/v1/subscriptions', { headers: { Authorization: `Bearer ${userToken}` } });
  check('P0-4f 订阅列表', subs.status === 200 && Array.isArray(subs.data?.items), `count=${subs.data?.items?.length}`);

  // ---- P0-5 导流跳转：签名 Token → 跳转 → 审计 ----
  // 用后台审计里的 token 走 /api/v1/redirect/:token
  const audit = await req('GET', '/api/v1/admin/redirect/audit?limit=1', { headers: { 'X-Admin-Token': ADMIN_TOKEN } });
  const auditToken = audit.data?.items?.[0]?.token;
  check('P0-5a 获取导流审计', audit.status === 200 && !!auditToken, `status=${audit.status}`);
  if (auditToken) {
    const redirect = await fetch(`${BASE}/api/v1/redirect/${auditToken}`, { redirect: 'manual' });
    const loc = redirect.headers.get('location');
    // 302 正常跳转；429 为日额度耗尽（A-5 导流日额度 20 次，属正确限流行为，非缺陷）
    check('P0-5b 导流跳转 302（或 429 额度限流）', redirect.status === 302 || redirect.status === 429, `status=${redirect.status} location=${loc?.slice(0, 50)}`);
  }
  const badRedirect = await req('GET', '/api/v1/redirect/invalid.token.here');
  check('P0-5c 非法 Token 400', badRedirect.status === 400, `status=${badRedirect.status}`);

  // ---- P0-6 采集治理：后台平台/任务 ----
  const plats = await req('GET', '/api/v1/admin/platforms', { headers: { 'X-Admin-Token': ADMIN_TOKEN } });
  check('P0-6a 平台全量列表', plats.status === 200 && plats.data?.platforms?.length >= 15, `count=${plats.data?.platforms?.length}`);
  const tasks = await req('GET', '/api/v1/admin/collect/tasks', { headers: { 'X-Admin-Token': ADMIN_TOKEN } });
  check('P0-6b 采集任务列表', tasks.status === 200 && Array.isArray(tasks.data?.tasks), `count=${tasks.data?.tasks?.length}`);

  // ---- P0-7 大屏统计 ----
  const screen = await req('GET', '/api/v1/screen/stats?days=7');
  const s = screen.data?.summary;
  check('P0-7a 大屏 summary 9 指标', screen.status === 200 && s && Object.keys(s).length === 9, `keys=${Object.keys(s ?? {}).length}`);
  check('P0-7b 大屏 trend/platforms/tags', Array.isArray(screen.data?.trend) && Array.isArray(screen.data?.platforms) && Array.isArray(screen.data?.tags), `trend=${screen.data?.trend?.length}`);
  const screenBad = await req('GET', '/api/v1/screen/stats?days=99');
  check('P0-7c 大屏非法 days 400', screenBad.status === 400, `status=${screenBad.status}`);

  // ---- P0-8 后台审核流转 ----
  // 插入一条待审核资源再流转
  const PGPASSWORD = process.env.PGPASSWORD;
  // 通过 API 无法直接插入，用 SQL 准备（见外部脚本）；此处验证审核队列接口
  const pending = await req('GET', '/api/v1/admin/resources?status=pending_review&page=1&pageSize=10', { headers: { 'X-Admin-Token': ADMIN_TOKEN } });
  check('P0-8a 待审核队列', pending.status === 200 && Array.isArray(pending.data?.items), `total=${pending.data?.total}`);
  const allRes = await req('GET', '/api/v1/admin/resources?status=all&page=1&pageSize=10', { headers: { 'X-Admin-Token': ADMIN_TOKEN } });
  check('P0-8b 全量资源视图', allRes.status === 200 && allRes.data?.total >= pending.data?.total, `total=${allRes.data?.total}`);
  const noAuth = await req('GET', '/api/v1/admin/resources');
  check('P0-8c 后台未鉴权 401', noAuth.status === 401, `status=${noAuth.status}`);

  // ---- P0-9 智能体对话（SSE） ----
  const agentRes = await fetch(`${BASE}/api/v1/agent/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ message: '我想找免费的AI资源，帮我推荐几个' }),
  });
  const sseText = await agentRes.text();
  const hasMeta = sseText.includes('event: meta') || sseText.includes('"type":"meta"');
  const hasDone = sseText.includes('event: done') || sseText.includes('"type":"done"');
  check('P0-9a 智能体 SSE meta→done', agentRes.status === 200 && hasMeta && hasDone, `status=${agentRes.status} meta=${hasMeta} done=${hasDone}`);
  check('P0-9b 降级标识 X-Degrade', agentRes.headers.get('x-degrade') === 'tool-direct', `x-degrade=${agentRes.headers.get('x-degrade')}`);
  const agentEmpty = await fetch(`${BASE}/api/v1/agent/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ message: '' }),
  });
  check('P0-9c 空消息 400', agentEmpty.status === 400, `status=${agentEmpty.status}`);
  const agentNoAuth = await fetch(`${BASE}/api/v1/agent/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: '推荐免费资源' }),
  });
  check('P0-9d 智能体未登录 401', agentNoAuth.status === 401, `status=${agentNoAuth.status}`);

  // ---- 汇总 ----
  console.log(results.join('\n'));
  console.log(`\n== 结果：${pass} 通过 / ${fail} 失败（共 ${pass + fail}） ==`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((err) => { console.error('验收脚本异常:', err); process.exit(1); });
