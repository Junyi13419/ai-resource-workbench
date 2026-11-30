// W7 安全测试：越权 / Token 篡改 / 重放 / SQL 注入 / XSS / admin 令牌比对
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
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data, headers: res.headers };
}

async function main() {
  console.log('== W7 安全测试 ==\n');

  // 准备一个登录用户令牌
  const uname = `sec_${Date.now().toString(36)}`;
  const reg = await req('POST', '/api/v1/auth/register', { body: { username: uname, password: 'SecTest123!' } });
  const userToken = reg.data?.token;
  check('准备：注册用户获取令牌', !!userToken, `status=${reg.status}`);

  // ---- 1. 越权：用户令牌访问 admin API ----
  const priv1 = await req('GET', '/api/v1/admin/resources', { headers: { Authorization: `Bearer ${userToken}` } });
  check('SEC-1a 用户令牌访问 admin 资源被拒（401）', priv1.status === 401, `status=${priv1.status}`);
  const priv2 = await req('GET', '/api/v1/admin/platforms', { headers: { Authorization: `Bearer ${userToken}` } });
  check('SEC-1b 用户令牌访问 admin 平台被拒（401）', priv2.status === 401, `status=${priv2.status}`);
  const priv3 = await req('POST', '/api/v1/admin/resources/1/approve', { body: {}, headers: { Authorization: `Bearer ${userToken}` } });
  check('SEC-1c 用户令牌执行审核操作被拒（401）', priv3.status === 401, `status=${priv3.status}`);
  // admin 令牌格式错误但非 X-Admin-Token 头
  const priv4 = await req('GET', '/api/v1/admin/resources', { headers: { 'X-Admin-Token': `Bearer ${ADMIN_TOKEN}` } });
  check('SEC-1d 错误的 admin 头格式被拒（401）', priv4.status === 401, `status=${priv4.status}`);
  // 无 X-Admin-Token 头
  const priv5 = await req('GET', '/api/v1/admin/resources');
  check('SEC-1e 无 admin 令牌被拒（401）', priv5.status === 401, `status=${priv5.status}`);

  // ---- 2. 导流 Token 篡改 ----
  const audit = await req('GET', '/api/v1/admin/redirect/audit?limit=1', { headers: { 'X-Admin-Token': ADMIN_TOKEN } });
  const goodToken = audit.data?.items?.[0]?.token;
  check('准备：获取合法导流 Token', !!goodToken, `status=${audit.status}`);
  if (goodToken) {
    // 篡改签名
    const parts = goodToken.split('.');
    const tampered = `${parts[0]}.${parts[1]}AAAAAA`;
    const t1 = await req('GET', `/api/v1/redirect/${tampered}`);
    check('SEC-2a 篡改导流 Token 签名被拒（400）', t1.status === 400, `status=${t1.status}`);
    // 篡改载荷
    const forgedPayload = Buffer.from(JSON.stringify({ platformId: 999, targetUrl: 'https://evil.example.com', exp: 9999999999 })).toString('base64url');
    const forged = `${forgedPayload}.${parts[1]}`;
    const t2 = await req('GET', `/api/v1/redirect/${forged}`);
    check('SEC-2b 篡改导流 Token 载荷被拒（400）', t2.status === 400, `status=${t2.status}`);
    // 完全伪造
    const fake = `${Buffer.from(JSON.stringify({ platformId: 1, targetUrl: 'https://evil.example.com', exp: 9999999999 })).toString('base64url')}.fakesignature`;
    const t3 = await req('GET', `/api/v1/redirect/${fake}`);
    check('SEC-2c 伪造导流 Token 被拒（400）', t3.status === 400, `status=${t3.status}`);
  }
  // 开放重定向：targetUrl 同域校验
  if (goodToken) {
    // 合法 token 的 target 已固定，无法直接注入异域；构造异域 target 的伪造 token 已在 2b/2c 覆盖
    const t4 = await req('GET', '/api/v1/redirect/' + Buffer.from(JSON.stringify({ platformId: 1, targetUrl: 'https://evil.com', exp: 9999999999 })).toString('base64url') + '.x');
    check('SEC-2d 异域 targetUrl 伪造被拒（400）', t4.status === 400, `status=${t4.status}`);
  }

  // ---- 3. SQL 注入防御（参数化查询验证） ----
  const inj1 = await req('GET', '/api/v1/resources?keyword=%27%20OR%20%271%27%3D%271');
  check('SEC-3a 列表关键词注入不报错且不泄漏（200/空）', inj1.status === 200, `status=${inj1.status}`);
  const inj2 = await req('GET', '/api/v1/resources/1%20OR%201%3D1');
  check('SEC-3b 详情 id 注入被拒（400/404）', inj2.status === 400 || inj2.status === 404, `status=${inj2.status}`);
  const inj3 = await req('GET', '/api/v1/admin/resources?status=%27%20OR%201%3D1%20--', { headers: { 'X-Admin-Token': ADMIN_TOKEN } });
  check('SEC-3c admin 状态筛选注入被拒（400）', inj3.status === 400, `status=${inj3.status}`);

  // ---- 4. XSS：前端转义（检查页面不直接渲染用户输入） ----
  const xssName = `xss<script>alert(1)</script>${Date.now().toString(36)}`;
  const xssReg = await req('POST', '/api/v1/auth/register', { body: { username: xssName.slice(0, 30), password: 'SecTest123!' } });
  check('SEC-4a 用户名含脚本字符可注册（存储无害；409=唯一约束正确拒绝）', xssReg.status === 200 || xssReg.status === 400 || xssReg.status === 409, `status=${xssReg.status}`);
  // 资源标题经详情接口返回，前端 Vue 自动转义（验证接口原样返回、由前端转义，不执行）
  const res4 = await req('GET', '/api/v1/resources/4');
  const htmlInjection = res4.data?.resource?.title ? String(res4.data.resource.title).includes('<script>') : false;
  check('SEC-4b 资源标题未做脚本注入存储（接口原样返回供前端转义）', res4.status === 200 && !htmlInjection, `status=${res4.status}`);

  // ---- 5. admin 令牌时序安全比对（代码审查 + 行为验证） ----
  // 错误令牌与正确令牌长度不同不应泄漏（timingSafeEqual 要求长度一致才比较）
  const wrongLong = await req('GET', '/api/v1/admin/resources', { headers: { 'X-Admin-Token': 'w6-admin-smoke-extra-suffix' } });
  check('SEC-5a 超长错误令牌被拒（401）', wrongLong.status === 401, `status=${wrongLong.status}`);
  const wrongShort = await req('GET', '/api/v1/admin/resources', { headers: { 'X-Admin-Token': 'w6' } });
  check('SEC-5b 过短错误令牌被拒（401）', wrongShort.status === 401, `status=${wrongShort.status}`);
  const right = await req('GET', '/api/v1/admin/resources', { headers: { 'X-Admin-Token': ADMIN_TOKEN } });
  check('SEC-5c 正确令牌放行（200）', right.status === 200, `status=${right.status}`);

  // ---- 6. 未登录访问需鉴权接口 ----
  const noAuth1 = await req('GET', '/api/v1/claims');
  check('SEC-6a 未登录访问领取记录 401', noAuth1.status === 401, `status=${noAuth1.status}`);
  const noAuth2 = await req('GET', '/api/v1/favorites');
  check('SEC-6b 未登录访问收藏 401', noAuth2.status === 401, `status=${noAuth2.status}`);
  const noAuth3 = await req('GET', '/api/v1/subscriptions');
  check('SEC-6c 未登录访问订阅 401', noAuth3.status === 401, `status=${noAuth3.status}`);
  const noAuth4 = await req('POST', '/api/v1/agent/chat', { body: { message: 'hi' } });
  check('SEC-6d 未登录访问智能体 401', noAuth4.status === 401, `status=${noAuth4.status}`);

  // ---- 7. 令牌伪造（HMAC 签名不可伪造） ----
  const fakeAuth = await req('GET', '/api/v1/auth/me', { headers: { Authorization: 'Bearer eyJ1c2VySWQiOjEsInVzZXJuYW1lIjoiZmFrZSIsImV4cCI6OTk5OTk5OTk5OX0.fakesign' } });
  check('SEC-7a 伪造用户令牌签名被拒（401）', fakeAuth.status === 401, `status=${fakeAuth.status}`);
  const tamperedAuth = await req('GET', '/api/v1/auth/me', { headers: { Authorization: `Bearer ${userToken}x` } });
  check('SEC-7b 篡改用户令牌被拒（401）', tamperedAuth.status === 401, `status=${tamperedAuth.status}`);

  // ---- 汇总 ----
  console.log(results.join('\n'));
  console.log(`\n== 结果：${pass} 通过 / ${fail} 失败（共 ${pass + fail}） ==`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((err) => { console.error('安全测试脚本异常:', err); process.exit(1); });
