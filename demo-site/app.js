/**
 * 全网AI资源聚合平台社区•神☯机SHENJI · 纯静态演示站
 * 数据取自项目数据库真实种子数据（2026-11-30 导出），全部交互在浏览器本地完成。
 * 无后端依赖，便于公网静态托管演示。
 */

// ============ 真实数据（来自项目 PG 导出） ============
const PLATFORMS = [
  { id: 1, key: 'deepseek', name: 'DeepSeek', cat: 'LLM' },
  { id: 2, key: 'kimi', name: 'Kimi', cat: 'LLM' },
  { id: 3, key: 'zhipu', name: '智谱 GLM', cat: 'LLM' },
  { id: 4, key: 'baidu_wenxin', name: '百度文心一言', cat: 'LLM' },
  { id: 5, key: 'aliyun_qianfan', name: '阿里千帆', cat: 'LLM' },
  { id: 6, key: 'minimax', name: 'MiniMax', cat: 'LLM' },
  { id: 7, key: 'baichuan', name: '百川智能', cat: 'LLM' },
  { id: 8, key: 'xiaomi_llm', name: '小米大模型', cat: 'LLM' },
  { id: 9, key: 'siliconflow', name: '硅基流动', cat: '生图' },
  { id: 10, key: 'gitee_ai', name: 'Gitee AI', cat: '开发工具' },
  { id: 11, key: 'liblibai', name: 'LiblibAI', cat: '生图' },
  { id: 12, key: 'volcengine_voice', name: '火山引擎语音', cat: '语音' },
  { id: 13, key: 'minimax_voice', name: 'MiniMax 语音', cat: '语音' },
  { id: 14, key: 'modelscope', name: '魔搭 ModelScope', cat: '模型社区' },
  { id: 15, key: 'nvidia_nim', name: 'NVIDIA NIM', cat: '模型服务' },
];

const TAG_STATS = [
  { tag: '免费额度', count: 3 }, { tag: 'LLM', count: 3 }, { tag: '生图', count: 2 },
  { tag: '大模型', count: 2 }, { tag: '积分', count: 1 }, { tag: '图像生成', count: 1 },
  { tag: '体验', count: 1 }, { tag: '文心', count: 1 }, { tag: '会员', count: 1 }, { tag: '兑换码', count: 1 },
];

const CLAIM_LABEL = { free: '免费', points: '积分', code: '兑换码', vip: '会员' };
const REGION_LABEL = { domestic: '国内', overseas: '海外' };

const RESOURCES = [
  { id: 1, title: 'DeepSeek 新用户免费额度', platform: 'deepseek', claim_method: 'free', region: 'domestic', quota: '免费 2000 万 tokens', deadline: '2026-12-30', tags: ['免费额度', 'LLM', '大模型'], risk: 0 },
  { id: 2, title: 'Kimi 平台免费体验包', platform: 'kimi', claim_method: 'free', region: 'domestic', quota: '免费 1500 万 tokens', deadline: '2026-12-15', tags: ['免费额度', 'LLM'], risk: 0 },
  { id: 3, title: '智谱 GLM 积分领取活动', platform: 'zhipu', claim_method: 'points', region: 'domestic', quota: '积分兑换', deadline: '2026-12-07', tags: ['积分', 'LLM', '大模型'], risk: 0 },
  { id: 4, title: 'Midjourney 生图免费体验', platform: 'baidu_wenxin', claim_method: 'free', region: 'overseas', quota: '免费 50 次生成', deadline: '2026-12-20', tags: ['生图', '免费额度', '体验'], risk: 1 },
  { id: 9, title: '百度文心一言会员专享', platform: 'baidu_wenxin', claim_method: 'vip', region: 'domestic', quota: '会员专享，每月专属额度', deadline: '', tags: ['会员', '文心'], risk: 0 },
  { id: 10, title: '硅基流动图像生成免费额度', platform: 'siliconflow', claim_method: 'free', region: 'domestic', quota: '新用户免费 2000 次图像生成', deadline: '', tags: ['图像生成', '生图', '免费额度'], risk: 0 },
  { id: 11, title: '智谱 GLM 兑换码礼包', platform: 'zhipu', claim_method: 'code', region: 'domestic', quota: '兑换码激活，含 100 万 tokens', deadline: '', tags: ['兑换码', 'LLM'], risk: 0 },
];

function platformName(key) {
  const p = PLATFORMS.find((x) => x.key === key);
  return p ? p.name : key;
}

// ============ 工具函数 ============
const $app = document.getElementById('app');
const $toast = document.getElementById('toast');
let toastTimer = null;
function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove('show'), 2200);
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ============ 路由 ============
const NAV = [
  { path: '/', label: '首页' },
  { path: '/resources', label: '资源库' },
  { path: '/screen', label: '数据大屏', href: './screen.html' },
  { path: '/claims', label: '领取记录' },
  { path: '/agent', label: 'AI 助手' },
  { path: '/admin', label: '管理后台' },
];

function renderNav(current) {
  document.getElementById('nav').innerHTML = NAV.map(
    (n) => `<a href="${n.href || '#' + n.path}" class="nav-link ${current === n.path ? 'active' : ''}">${n.label}</a>`,
  ).join('');
}

function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, query] = h.split('?');
  return { path: path || '/', params: new URLSearchParams(query || '') };
}

function route() {
  const { path, params } = parseHash();
  renderNav(path);
  window.scrollTo(0, 0);
  const routes = {
    '/': pageHome,
    '/resources': pageResources,
    '/screen': pageScreen,
    '/claims': pageClaims,
    '/agent': pageAgent,
    '/admin': pageAdmin,
  };
  (routes[path] || pageHome)($app, params);
}

// ============ 页面：首页 ============
function pageHome(el) {
  const tagCount = TAG_STATS.length;
  el.innerHTML = `
    <section class="home">
      <div class="hero">
        <h1>全网AI资源聚合平台社区•神☯机SHENJI</h1>
        <p class="desc">聚合 LLM、生图、语音、3D 等 AI 资源，一站式检索、筛选与导流跳转。覆盖 15 家主流平台，让好资源不再难找。</p>
        <div class="hero-actions">
          <a href="#/resources" class="btn btn-primary">进入资源库 →</a>
          <a href="./screen.html" class="btn btn-ghost">查看数据大屏 →</a>
        </div>
      </div>
      <div class="stats">
        <div class="stat"><div class="stat-num">${PLATFORMS.length}</div><div class="stat-label">接入平台</div></div>
        <div class="stat"><div class="stat-num">${RESOURCES.length}</div><div class="stat-label">已收录资源</div></div>
        <div class="stat"><div class="stat-num">${tagCount}</div><div class="stat-label">资源标签</div></div>
        <div class="stat"><div class="stat-num">4</div><div class="stat-label">领取方式</div></div>
      </div>
      <div class="panel">
        <h3>热门标签 <span class="panel-sub">点击筛选资源</span></h3>
        <div class="tag-cloud">
          ${TAG_STATS.map((t) => `<a href="#/resources?tag=${encodeURIComponent(t.tag)}" class="tag">${esc(t.tag)}<span class="tag-count">${t.count}</span></a>`).join('')}
        </div>
      </div>
      <div class="panel">
        <h3>最新收录 <span class="panel-sub">已发布资源</span></h3>
        <div class="card-list">
          ${RESOURCES.slice(0, 4).map(resourceCard).join('')}
        </div>
      </div>
    </section>`;
  bindClaimButtons(el);
}

function resourceCard(r) {
  const badge = CLAIM_LABEL[r.claim_method] || r.claim_method;
  return `
    <div class="card" data-id="${r.id}">
      <div class="card-head">
        <span class="card-title">${esc(r.title)}</span>
        <span class="badge badge-${r.claim_method}">${badge}</span>
      </div>
      <div class="card-meta">
        <span class="chip">${esc(platformName(r.platform))}</span>
        <span class="chip">${REGION_LABEL[r.region] || r.region}</span>
        ${r.deadline ? `<span class="chip chip-deadline">截止 ${esc(r.deadline)}</span>` : ''}
      </div>
      ${r.quota ? `<div class="card-desc">${esc(r.quota)}</div>` : ''}
      <div class="card-tags">${r.tags.map((t) => `<span class="mini-tag">${esc(t)}</span>`).join('')}</div>
      <div class="card-foot">
        <button class="btn btn-claim" data-claim="${r.id}">立即领取</button>
        <a class="link-detail" href="#/resources?id=${r.id}">详情 →</a>
      </div>
    </div>`;
}

// ============ 页面：资源库 ============
let resState = { keyword: '', platform: '', claim: '', region: '', sort: 'default' };
function pageResources(el, params) {
  const tagFilter = params.get('tag') || '';
  const idFilter = params.get('id') || '';
  if (idFilter) return pageResourceDetail(el, Number(idFilter));
  if (tagFilter) resState.keyword = tagFilter;

  el.innerHTML = `
    <section class="resources">
      <div class="page-head">
        <h2>资源库</h2>
        <p class="sub">共 <b>${RESOURCES.length}</b> 条已收录资源，支持多维筛选与导流跳转。</p>
      </div>
      <div class="filters">
        <select id="fPlatform" class="select"><option value="">全部平台</option>${PLATFORMS.map((p) => `<option value="${p.key}">${p.name}</option>`).join('')}</select>
        <select id="fClaim" class="select"><option value="">全部领取方式</option>${Object.entries(CLAIM_LABEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <select id="fRegion" class="select"><option value="">全部地区</option><option value="domestic">国内</option><option value="overseas">海外</option></select>
        <select id="fSort" class="select"><option value="default">默认排序</option><option value="id">按编号</option></select>
        <div class="search-box">
          <input id="fKeyword" class="input" placeholder="搜索资源标题 / 标签…" value="${esc(resState.keyword)}" />
          <button id="btnSearch" class="btn btn-primary">搜索</button>
        </div>
      </div>
      <div id="resList"></div>
    </section>`;

  document.getElementById('fPlatform').value = resState.platform;
  document.getElementById('fClaim').value = resState.claim;
  document.getElementById('fRegion').value = resState.region;
  document.getElementById('fSort').value = resState.sort;

  const apply = () => {
    resState.platform = document.getElementById('fPlatform').value;
    resState.claim = document.getElementById('fClaim').value;
    resState.region = document.getElementById('fRegion').value;
    resState.sort = document.getElementById('fSort').value;
    resState.keyword = document.getElementById('fKeyword').value.trim();
    renderResList();
  };
  ['fPlatform', 'fClaim', 'fRegion', 'fSort'].forEach((id) => document.getElementById(id).addEventListener('change', apply));
  document.getElementById('btnSearch').addEventListener('click', apply);
  document.getElementById('fKeyword').addEventListener('keyup', (e) => { if (e.key === 'Enter') apply(); });
  renderResList();
}

function renderResList() {
  let list = RESOURCES.filter((r) => {
    if (resState.platform && r.platform !== resState.platform) return false;
    if (resState.claim && r.claim_method !== resState.claim) return false;
    if (resState.region && r.region !== resState.region) return false;
    if (resState.keyword) {
      const kw = resState.keyword.toLowerCase();
      const hay = (r.title + ' ' + r.tags.join(' ') + ' ' + platformName(r.platform)).toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
  if (resState.sort === 'id') list = [...list].sort((a, b) => a.id - b.id);
  const box = document.getElementById('resList');
  box.innerHTML = list.length
    ? `<div class="result-count">找到 <b>${list.length}</b> 条资源</div><div class="card-list">${list.map(resourceCard).join('')}</div>`
    : `<div class="state empty">暂无符合条件的资源，试试调整筛选条件。</div>`;
  bindClaimButtons(box);
}

function pageResourceDetail(el, id) {
  const r = RESOURCES.find((x) => x.id === id);
  if (!r) { el.innerHTML = `<div class="state empty">资源不存在，<a href="#/resources">返回资源库</a></div>`; return; }
  el.innerHTML = `
    <section class="detail">
      <a href="#/resources" class="back">← 返回资源库</a>
      <div class="detail-card">
        <div class="detail-head">
          <h2>${esc(r.title)}</h2>
          <span class="badge badge-${r.claim_method}">${CLAIM_LABEL[r.claim_method]}</span>
        </div>
        <div class="detail-grid">
          <div class="detail-kv"><span>所属平台</span><b>${esc(platformName(r.platform))}</b></div>
          <div class="detail-kv"><span>地区</span><b>${REGION_LABEL[r.region]}</b></div>
          <div class="detail-kv"><span>领取方式</span><b>${CLAIM_LABEL[r.claim_method]}</b></div>
          <div class="detail-kv"><span>截止日期</span><b>${r.deadline || '长期有效'}</b></div>
        </div>
        <div class="detail-section"><h4>额度说明</h4><p>${esc(r.quota || '详见平台页面说明')}</p></div>
        <div class="detail-section"><h4>资源标签</h4><div>${r.tags.map((t) => `<span class="mini-tag">${esc(t)}</span>`).join('')}</div></div>
        <div class="notice">演示站：领取按钮为本地模拟，不会跳转到真实平台，也不会产生真实领取行为。</div>
        <button class="btn btn-primary btn-lg" data-claim="${r.id}">立即领取</button>
      </div>
    </section>`;
  bindClaimButtons(el);
}

// ============ 页面：领取记录 ============
let claims = [];
function bindClaimButtons(scope) {
  scope.querySelectorAll('[data-claim]').forEach((btn) => {
    if (btn._bound) return;
    btn._bound = true;
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-claim'));
      const r = RESOURCES.find((x) => x.id === id);
      claims.unshift({ ...r, time: new Date().toLocaleString('zh-CN') });
      toast(`已模拟领取：${r.title}`);
    });
  });
}
function pageClaims(el) {
  el.innerHTML = `
    <section class="claims">
      <div class="page-head"><h2>领取记录</h2><p class="sub">当前为本地演示数据，刷新页面后重置。</p></div>
      <div id="claimList">${claims.length ? claims.map((c) => `
        <div class="claim-row">
          <div><b>${esc(c.title)}</b><div class="claim-meta">${esc(platformName(c.platform))} · ${CLAIM_LABEL[c.claim_method]} · ${c.time}</div></div>
          <span class="badge badge-success">已领取</span>
        </div>`).join('') : `<div class="state empty">还没有领取记录，<a href="#/resources">去资源库看看</a>。</div>`}</div>
    </section>`;
}

// ============ 页面：数据大屏 ============
function pageScreen(el) {
  const methodCount = { free: 0, points: 0, code: 0, vip: 0 };
  const regionCount = { domestic: 0, overseas: 0 };
  RESOURCES.forEach((r) => { methodCount[r.claim_method]++; regionCount[r.region]++; });
  const maxMethod = Math.max(...Object.values(methodCount), 1);
  el.innerHTML = `
    <section class="screen">
      <div class="screen-head"><h2>运营数据大屏</h2><span class="screen-tag">演示数据 · 1920×1080 自适应</span></div>
      <div class="screen-grid">
        <div class="screen-card big">
          <div class="screen-num">${PLATFORMS.length}</div><div class="screen-label">接入平台</div>
        </div>
        <div class="screen-card big">
          <div class="screen-num">${RESOURCES.length}</div><div class="screen-label">已收录资源</div>
        </div>
        <div class="screen-card big">
          <div class="screen-num">${TAG_STATS.length}</div><div class="screen-label">资源标签</div>
        </div>
        <div class="screen-card big">
          <div class="screen-num ok">100%</div><div class="screen-label">健康检查通过</div>
        </div>
        <div class="screen-card chart-card">
          <h4>领取方式分布</h4>
          <div class="bars">
            ${Object.entries(CLAIM_LABEL).map(([k, v]) => `
              <div class="bar-row">
                <span class="bar-label">${v}</span>
                <div class="bar-track"><div class="bar-fill" style="width:${(methodCount[k] / maxMethod) * 100}%"></div></div>
                <span class="bar-num">${methodCount[k]}</span>
              </div>`).join('')}
          </div>
        </div>
        <div class="screen-card chart-card">
          <h4>资源地区分布</h4>
          <div class="donut-wrap">
            <div class="donut" style="background:conic-gradient(#1f4e79 0 ${(regionCount.domestic / RESOURCES.length) * 100}%, #f0b429 ${(regionCount.domestic / RESOURCES.length) * 100}% 100%)">
              <div class="donut-hole"><b>${RESOURCES.length}</b><span>总计</span></div>
            </div>
            <div class="legend">
              <div><i class="dot blue"></i>国内 <b>${regionCount.domestic}</b></div>
              <div><i class="dot gold"></i>海外 <b>${regionCount.overseas}</b></div>
            </div>
          </div>
        </div>
        <div class="screen-card chart-card wide">
          <h4>平台资源覆盖（Top）</h4>
          <div class="platform-grid">
            ${PLATFORMS.slice(0, 10).map((p) => {
              const c = RESOURCES.filter((r) => r.platform === p.key).length;
              return `<div class="pf-cell"><span>${p.name}</span><b class="${c ? 'has' : ''}">${c}</b></div>`;
            }).join('')}
          </div>
        </div>
      </div>
    </section>`;
}

// ============ 页面：AI 助手 ============
let chatLog = [];
function pageAgent(el) {
  if (!chatLog.length) chatLog.push({ role: 'bot', text: '你好！我是 AI 资源助手，可以帮你搜索、推荐 AI 资源，或查询资源的领取指引。试试问我「有哪些免费的 AI 资源」。' });
  el.innerHTML = `
    <section class="agent">
      <div class="page-head"><h2>AI 资源助手</h2><p class="sub">对话式检索 · 工具调用 · 结果卡片（演示为本地规则匹配）</p></div>
      <div class="chat-box">
        <div class="chat-log" id="chatLog">${chatLog.map((m) => `
          <div class="msg ${m.role}"><div class="msg-avatar">${m.role === 'bot' ? 'AI' : '我'}</div><div class="msg-body">${m.text}</div></div>`).join('')}</div>
        <div class="chat-input">
          <input id="chatInput" class="input" placeholder="输入你的问题，例如：有哪些免费的 AI 资源？" />
          <button id="chatSend" class="btn btn-primary">发送</button>
        </div>
        <div class="quick-q">
          <button class="q-chip">有哪些免费的 AI 资源</button>
          <button class="q-chip">推荐生图类资源</button>
          <button class="q-chip">DeepSeek 怎么领取</button>
        </div>
      </div>
    </section>`;
  const send = () => {
    const input = document.getElementById('chatInput');
    const q = input.value.trim();
    if (!q) return;
    chatLog.push({ role: 'user', text: esc(q) });
    chatLog.push({ role: 'bot', text: agentReply(q) });
    input.value = '';
    pageAgent(el);
    const log = document.getElementById('chatLog');
    log.scrollTop = log.scrollHeight;
  };
  document.getElementById('chatSend').addEventListener('click', send);
  document.getElementById('chatInput').addEventListener('keyup', (e) => { if (e.key === 'Enter') send(); });
  el.querySelectorAll('.q-chip').forEach((c) => c.addEventListener('click', () => {
    document.getElementById('chatInput').value = c.textContent;
    send();
  }));
  const log = document.getElementById('chatLog');
  log.scrollTop = log.scrollHeight;
}

function agentReply(q) {
  const text = q.toLowerCase();
  let matched = RESOURCES;
  if (/免费|free/.test(text)) matched = matched.filter((r) => r.claim_method === 'free');
  if (/生图|图像|图片/.test(text)) matched = matched.filter((r) => r.tags.some((t) => /生图|图像/.test(t)));
  if (/积分/.test(text)) matched = matched.filter((r) => r.claim_method === 'points');
  if (/兑换码/.test(text)) matched = matched.filter((r) => r.claim_method === 'code');
  if (/海外/.test(text)) matched = matched.filter((r) => r.region === 'overseas');
  if (/领取|怎么|指引/.test(text)) {
    const r = RESOURCES.find((x) => text.includes(x.platform) || text.includes(x.title.slice(0, 4).toLowerCase()));
    if (r) return `「${esc(r.title)}」的领取方式：${CLAIM_LABEL[r.claim_method]}。${esc(r.quota || '')}。可前往「${esc(platformName(r.platform))}」官网按活动页指引操作。`;
  }
  if (!matched.length) return `暂时没有找到与「${esc(q.slice(0, 12))}」相关的已发布资源，可以换个关键词再试试。`;
  const lines = matched.slice(0, 5).map((r, i) => `${i + 1}. ${esc(r.title)}（${esc(platformName(r.platform))} · ${REGION_LABEL[r.region]} · 领取方式：${CLAIM_LABEL[r.claim_method]}）`);
  return `找到 ${matched.length} 个相关资源：\n${lines.join('\n')}`;
}

// ============ 页面：管理后台 ============
function pageAdmin(el) {
  el.innerHTML = `
    <section class="admin">
      <div class="page-head"><h2>管理后台</h2><p class="sub">资源审核 · 采集任务 · 导流审计（演示视图）</p></div>
      <div class="admin-cards">
        <div class="mini-stat"><b>${RESOURCES.length}</b><span>资源总数</span></div>
        <div class="mini-stat"><b>${RESOURCES.length}</b><span>已发布</span></div>
        <div class="mini-stat"><b>0</b><span>待审核</span></div>
        <div class="mini-stat"><b>15</b><span>采集平台</span></div>
      </div>
      <div class="panel">
        <h3>资源列表</h3>
        <table class="table">
          <thead><tr><th>ID</th><th>资源标题</th><th>平台</th><th>领取方式</th><th>地区</th><th>状态</th></tr></thead>
          <tbody>
            ${RESOURCES.map((r) => `<tr>
              <td>${r.id}</td><td>${esc(r.title)}</td><td>${esc(platformName(r.platform))}</td>
              <td><span class="badge badge-${r.claim_method}">${CLAIM_LABEL[r.claim_method]}</span></td>
              <td>${REGION_LABEL[r.region]}</td><td><span class="badge badge-success">已发布</span></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="notice">演示站后台为只读视图，不含真实鉴权与写入操作。</div>
    </section>`;
}

// ============ 启动 ============
document.getElementById('userBtn').addEventListener('click', () => toast('演示站：用户中心功能在完整版中提供'));
window.addEventListener('hashchange', route);
route();
