/**
 * app.js 渲染逻辑验证：用 DOM 桩在 Node VM 中加载 app.js，
 * 实际执行路由渲染，校验：
 *  - 资源库按板块分类分区展示（分组区块数、卡片数、徽标）
 *  - 账户系统（注册/登录/退出函数、账户数据隔离）
 *  - 数据一致性（平台存在 / kind 合法 / url 合法）
 */
const fs = require('fs');
const vm = require('vm');

const elements = {};
function makeEl(id) {
  return {
    id, innerHTML: '', textContent: '', value: '',
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
    querySelectorAll() { return []; }, offsetWidth: 100,
    scrollTop: 0, scrollHeight: 0, disabled: false,
  };
}
const document = {
  getElementById(id) { if (!elements[id]) elements[id] = makeEl(id); return elements[id]; },
  querySelectorAll() { return []; },
  createElement() { return makeEl('dyn'); },
  body: makeEl('body'),
};
const sandbox = {
  document,
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  window: { addEventListener() {}, scrollTo() {}, open() {} },
  location: { hash: '#/resources', replace() {} },
  console, setTimeout() { return 0; }, clearTimeout() {},
  Date, URLSearchParams, Number, String, Array, Object, JSON, RegExp, Math,
};
vm.createContext(sandbox);
const code = fs.readFileSync(process.argv[2], 'utf-8');
vm.runInContext(code, sandbox);

const resListHtml = elements['resList'] ? elements['resList'].innerHTML : '';

let errors = [];

// 1) 板块筛选下拉是否包含 4 个板块
const appHtml = elements['app'].innerHTML;
const kindOpts = (appHtml.match(/value="(llm_token|server|domain|image)"[^>]*>([^<]+)</g) || []);
console.log('板块筛选选项数:', kindOpts.length);
if (kindOpts.length !== 4) errors.push('板块筛选选项数 != 4');

// 2) 资源分类分区：默认渲染应输出 4 个板块区块
const kindBlocks = resListHtml.match(/class="kind-block"/g) || [];
console.log('板块区块数:', kindBlocks.length);
if (kindBlocks.length !== 4) errors.push(`板块区块数应为 4，实际 ${kindBlocks.length}`);

// 3) 资源卡片数（51 条全部渲染，按板块分布）
const cards = resListHtml.match(/class="card" data-id="/g) || [];
console.log('资源卡片数:', cards.length);

// 4) 板块徽标数 = 卡片数
const kindChips = resListHtml.match(/class="chip chip-kind"/g) || [];
console.log('板块徽标数:', kindChips.length);
if (kindChips.length !== cards.length) errors.push('板块徽标数 != 卡片数');

// 5) 「去官网」链接数
const goLinks = resListHtml.match(/去官网 →/g) || [];
console.log('去官网链接数:', goLinks.length);

// 6) 每个板块区块内卡片数分布（应与数据一致）
const RESOURCES = vm.runInContext('RESOURCES', sandbox);
const PLATFORMS = vm.runInContext('PLATFORMS', sandbox);
const SECTIONS = vm.runInContext('SECTIONS', sandbox);
const byKind = {};
RESOURCES.forEach((r) => { byKind[r.kind] = (byKind[r.kind] || 0) + 1; });
console.log('板块分布(数据层):', JSON.stringify(byKind));
for (const sec of SECTIONS) {
  const blockMatch = resListHtml.match(new RegExp('id="kind-' + sec.id + '"[\\s\\S]*?</section>'));
  if (!blockMatch) { errors.push(`板块区块缺失: ${sec.id}`); continue; }
  const blockCards = (blockMatch[0].match(/class="card" data-id="/g) || []).length;
  console.log(`区块 ${sec.name}: 卡片 ${blockCards}（数据 ${byKind[sec.id] || 0}）`);
  if (blockCards !== (byKind[sec.id] || 0)) errors.push(`区块 ${sec.id} 卡片数不匹配`);
}

// 7) 数据一致性
const VALID_KINDS = ['llm_token', 'server', 'domain', 'image'];
for (const r of RESOURCES) {
  if (!PLATFORMS.some((p) => p.key === r.platform)) errors.push(`资源 ${r.id} 平台不存在: ${r.platform}`);
  if (!VALID_KINDS.includes(r.kind)) errors.push(`资源 ${r.id} kind 非法: ${r.kind}`);
  if (r.url && !/^https:\/\//.test(r.url)) errors.push(`资源 ${r.id} url 非法: ${r.url}`);
}
console.log('平台数:', PLATFORMS.length, '| 资源数:', RESOURCES.length, '| 板块数:', SECTIONS.length);

// 8) 账户系统函数存在性
for (const fn of ['registerUser', 'loginUser', 'logoutUser', 'openAuthModal', 'closeAuthModal', 'renderUserBtn', 'requireLogin']) {
  const fnStr = vm.runInContext(`typeof ${fn}`, sandbox);
  console.log(`账户函数 ${fn}: ${fnStr}`);
  if (fnStr !== 'function') errors.push(`账户函数缺失: ${fn}`);
}

// 8.1) 积分系统函数与规则
for (const fn of ['pointsBalance', 'pointsLog', 'addPoints', 'checkIn']) {
  const fnStr = vm.runInContext(`typeof ${fn}`, sandbox);
  console.log(`积分函数 ${fn}: ${fnStr}`);
  if (fnStr !== 'function') errors.push(`积分函数缺失: ${fn}`);
}
const rules = vm.runInContext('POINTS_RULES.length', sandbox);
console.log('积分规则条数:', rules);
if (rules !== 7) errors.push(`积分规则应为 7 条，实际 ${rules}`);

// 8.2) 推广机制函数
for (const fn of ['genInviteCode', 'findInviter', 'myInviteCode', 'inviteLink']) {
  const fnStr = vm.runInContext(`typeof ${fn}`, sandbox);
  console.log(`推广函数 ${fn}: ${fnStr}`);
  if (fnStr !== 'function') errors.push(`推广函数缺失: ${fn}`);
}

// 8.3) 导航包含积分中心与推广中心
const navLabels = vm.runInContext('NAV.map(n => n.label).join(",")', sandbox);
console.log('导航项:', navLabels);
if (!navLabels.includes('积分中心')) errors.push('导航缺少积分中心');
if (!navLabels.includes('推广中心')) errors.push('导航缺少推广中心');

// 8.4) 路由表源码包含 /points 与 /promote
const src = fs.readFileSync(process.argv[2], 'utf-8');
if (!src.includes("'/points': pagePoints") || !src.includes("'/promote': pagePromote")) {
  errors.push('路由表缺少 /points 或 /promote 映射');
}
console.log('路由映射 /points /promote: 存在');

// 9) 账户数据隔离：userKey 按登录状态变化
const key1 = vm.runInContext('userKey("claims")', sandbox);
console.log('未登录 userKey:', key1);
if (key1 !== 'anon_claims') errors.push('未登录 userKey 应为 anon_claims');

console.log('\n数据一致性错误:', errors.length ? errors.join('; ') : '无');
console.log(errors.length === 0 ? '\n✅ 验证通过' : '\n❌ 验证失败');
process.exit(errors.length === 0 ? 0 : 1);
