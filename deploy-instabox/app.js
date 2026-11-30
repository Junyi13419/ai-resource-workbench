/**
 * 全网AI资源聚合平台社区•神☯机SHENJI · 纯静态演示站
 * 数据取自项目数据库真实种子数据（2026-11-30 导出），全部交互在浏览器本地完成。
 * 业务范围（依据项目交付方案 MVP 范围）：
 *   浏览/筛选/详情/领取、导流跳转、收藏、订阅、智能体、数据大屏、个人中心、后台审核
 * 无后端依赖，便于公网静态托管演示；领取/收藏/订阅/额度数据存 localStorage，刷新不丢。
 */

// ============ 真实数据（国内 15 家 + 国外 12 家，共 27 家全网平台） ============
const PLATFORMS = [
  // —— 国内平台 ——
  { id: 1, key: 'deepseek', name: 'DeepSeek', cat: 'LLM', home: 'https://platform.deepseek.com' },
  { id: 2, key: 'kimi', name: 'Kimi', cat: 'LLM', home: 'https://platform.moonshot.cn' },
  { id: 3, key: 'zhipu', name: '智谱 GLM', cat: 'LLM', home: 'https://open.bigmodel.cn' },
  { id: 4, key: 'baidu_wenxin', name: '百度文心一言', cat: 'LLM', home: 'https://yiyan.baidu.com' },
  { id: 5, key: 'aliyun_qianfan', name: '阿里千帆', cat: 'LLM', home: 'https://bailian.console.aliyun.com' },
  { id: 6, key: 'minimax', name: 'MiniMax', cat: 'LLM', home: 'https://platform.minimaxi.com' },
  { id: 7, key: 'baichuan', name: '百川智能', cat: 'LLM', home: 'https://www.baichuan-ai.com' },
  { id: 8, key: 'xiaomi_llm', name: '小米大模型', cat: 'LLM', home: 'https://www.mimo.mi.com' },
  { id: 9, key: 'siliconflow', name: '硅基流动', cat: '生图', home: 'https://cloud.siliconflow.cn' },
  { id: 10, key: 'gitee_ai', name: 'Gitee AI', cat: '开发工具', home: 'https://ai.gitee.com' },
  { id: 11, key: 'liblibai', name: 'LiblibAI', cat: '生图', home: 'https://www.liblib.art' },
  { id: 12, key: 'volcengine_voice', name: '火山引擎语音', cat: '语音', home: 'https://www.volcengine.com' },
  { id: 13, key: 'minimax_voice', name: 'MiniMax 语音', cat: '语音', home: 'https://www.minimaxi.com' },
  { id: 14, key: 'modelscope', name: '魔搭 ModelScope', cat: '模型社区', home: 'https://www.modelscope.cn' },
  { id: 15, key: 'nvidia_nim', name: 'NVIDIA NIM', cat: '模型服务', home: 'https://build.nvidia.com' },
  // —— 国外平台 ——
  { id: 16, key: 'openai', name: 'OpenAI', cat: 'LLM', home: 'https://platform.openai.com' },
  { id: 17, key: 'anthropic', name: 'Anthropic Claude', cat: 'LLM', home: 'https://console.anthropic.com' },
  { id: 18, key: 'google_gemini', name: 'Google Gemini', cat: 'LLM', home: 'https://ai.google.dev' },
  { id: 19, key: 'xai', name: 'xAI Grok', cat: 'LLM', home: 'https://console.x.ai' },
  { id: 20, key: 'meta_llama', name: 'Meta Llama', cat: 'LLM', home: 'https://www.llama.com' },
  { id: 21, key: 'mistral', name: 'Mistral AI', cat: 'LLM', home: 'https://console.mistral.ai' },
  { id: 22, key: 'groq', name: 'Groq', cat: 'LLM', home: 'https://console.groq.com' },
  { id: 23, key: 'stability', name: 'Stability AI', cat: '生图', home: 'https://platform.stability.ai' },
  { id: 24, key: 'replicate', name: 'Replicate', cat: '模型服务', home: 'https://replicate.com' },
  { id: 25, key: 'huggingface', name: 'Hugging Face', cat: '模型社区', home: 'https://huggingface.co' },
  { id: 26, key: 'fal_ai', name: 'Fal.ai', cat: '生图', home: 'https://fal.ai' },
  { id: 27, key: 'together', name: 'Together AI', cat: '模型服务', home: 'https://api.together.xyz' },
];

const TAG_STATS = [
  { tag: '免费额度', count: 15 }, { tag: 'LLM', count: 11 }, { tag: '海外', count: 12 },
  { tag: '生图', count: 4 }, { tag: '大模型', count: 2 }, { tag: '模型服务', count: 3 },
  { tag: '积分', count: 1 }, { tag: '图像生成', count: 1 }, { tag: '体验', count: 1 }, { tag: '文心', count: 1 },
  { tag: '会员', count: 1 }, { tag: '兑换码', count: 1 }, { tag: '推理', count: 1 }, { tag: '开源', count: 1 },
];

const CLAIM_LABEL = { free: '免费', points: '积分', code: '兑换码', vip: '会员' };
const REGION_LABEL = { domestic: '国内', overseas: '海外' };
const CAT_LABEL = { LLM: 'LLM', 生图: '生图', 语音: '语音', 开发工具: '工具', 模型社区: '社区', 模型服务: '服务' };

const RESOURCES = [
  // —— 国内资源 ——
  { id: 1, title: 'DeepSeek 新用户免费额度', platform: 'deepseek', claim_method: 'free', region: 'domestic', quota: '免费 2000 万 tokens', deadline: '2026-12-30', tags: ['免费额度', 'LLM', '大模型'], risk: 0 },
  { id: 2, title: 'Kimi 平台免费体验包', platform: 'kimi', claim_method: 'free', region: 'domestic', quota: '免费 1500 万 tokens', deadline: '2026-12-15', tags: ['免费额度', 'LLM'], risk: 0 },
  { id: 3, title: '智谱 GLM 积分领取活动', platform: 'zhipu', claim_method: 'points', region: 'domestic', quota: '积分兑换', deadline: '2026-12-07', tags: ['积分', 'LLM', '大模型'], risk: 0 },
  { id: 4, title: '文心一言生图免费体验', platform: 'baidu_wenxin', claim_method: 'free', region: 'overseas', quota: '免费 50 次生成', deadline: '2026-12-20', tags: ['生图', '免费额度', '体验'], risk: 1 },
  { id: 9, title: '百度文心一言会员专享', platform: 'baidu_wenxin', claim_method: 'vip', region: 'domestic', quota: '会员专享，每月专属额度', deadline: '', tags: ['会员', '文心'], risk: 0 },
  { id: 10, title: '硅基流动图像生成免费额度', platform: 'siliconflow', claim_method: 'free', region: 'domestic', quota: '新用户免费 2000 次图像生成', deadline: '', tags: ['图像生成', '生图', '免费额度'], risk: 0 },
  { id: 11, title: '智谱 GLM 兑换码礼包', platform: 'zhipu', claim_method: 'code', region: 'domestic', quota: '兑换码激活，含 100 万 tokens', deadline: '', tags: ['兑换码', 'LLM'], risk: 0 },
  // —— 国外资源（需海外网络环境，部分需海外手机号/支付验证） ——
  { id: 16, title: 'OpenAI 新用户赠送额度', platform: 'openai', claim_method: 'free', region: 'overseas', quota: '新用户赠送 $5 API 额度', deadline: '2026-12-31', tags: ['免费额度', 'LLM', '海外'], risk: 1 },
  { id: 17, title: 'Anthropic Claude 新用户赠送额度', platform: 'anthropic', claim_method: 'free', region: 'overseas', quota: '新用户赠送 $5 使用额度', deadline: '2026-12-31', tags: ['免费额度', 'LLM', '海外'], risk: 1 },
  { id: 18, title: 'Google Gemini API 免费层', platform: 'google_gemini', claim_method: 'free', region: 'overseas', quota: 'Gemini Flash 系列免费调用（限速）', deadline: '', tags: ['免费额度', 'LLM', '海外'], risk: 0 },
  { id: 19, title: 'xAI Grok 新用户赠送额度', platform: 'xai', claim_method: 'free', region: 'overseas', quota: '新用户赠送 $25 额度', deadline: '2026-12-31', tags: ['免费额度', 'LLM', '海外'], risk: 1 },
  { id: 22, title: 'Groq 免费推理额度', platform: 'groq', claim_method: 'free', region: 'overseas', quota: '免费层高速推理（限速）', deadline: '', tags: ['免费额度', 'LLM', '推理', '海外'], risk: 0 },
  { id: 20, title: 'Meta Llama 开源模型免费使用', platform: 'meta_llama', claim_method: 'free', region: 'overseas', quota: 'Llama 系列开源模型免费使用', deadline: '', tags: ['开源', 'LLM', '海外'], risk: 0 },
  { id: 21, title: 'Mistral 平台新用户额度', platform: 'mistral', claim_method: 'free', region: 'overseas', quota: 'La Plateforme 新用户赠送额度', deadline: '2026-12-31', tags: ['免费额度', 'LLM', '海外'], risk: 1 },
  { id: 25, title: 'Hugging Face 免费推理额度', platform: 'huggingface', claim_method: 'free', region: 'overseas', quota: 'Inference API 免费额度', deadline: '', tags: ['免费额度', '模型服务', '海外'], risk: 0 },
  { id: 23, title: 'Stability AI 生图免费额度', platform: 'stability', claim_method: 'free', region: 'overseas', quota: '生图模型免费额度', deadline: '2026-12-31', tags: ['免费额度', '生图', '海外'], risk: 1 },
  { id: 24, title: 'Replicate 新用户免费额度', platform: 'replicate', claim_method: 'free', region: 'overseas', quota: '新用户赠送免费额度', deadline: '2026-12-31', tags: ['免费额度', '模型服务', '海外'], risk: 1 },
  { id: 26, title: 'Fal.ai 生图免费额度', platform: 'fal_ai', claim_method: 'free', region: 'overseas', quota: '生图/视频模型免费额度', deadline: '2026-12-31', tags: ['免费额度', '生图', '海外'], risk: 1 },
  { id: 27, title: 'Together AI 新用户赠送额度', platform: 'together', claim_method: 'free', region: 'overseas', quota: '新用户赠送 $5 额度', deadline: '2026-12-31', tags: ['免费额度', '模型服务', '海外'], risk: 1 },
];

function platformName(key) {
  const p = PLATFORMS.find((x) => x.key === key);
  return p ? p.name : key;
}
function platformHome(key) {
  const p = PLATFORMS.find((x) => x.key === key);
  return p ? p.home : '#';
}

// ============ 工具函数 ============
const $app = document.getElementById('app');
const $toast = document.getElementById('toast');
let toastTimer = null;
function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove('show'), 2400);
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* localStorage 持久化：领取 / 收藏 / 订阅 / 导流额度 / 对话 */
const store = {
  get(key, def) {
    try { const v = localStorage.getItem('sj_' + key); return v ? JSON.parse(v) : def; }
    catch (e) { return def; }
  },
  set(key, val) {
    try { localStorage.setItem('sj_' + key, JSON.stringify(val)); } catch (e) {}
  },
};
let claims = store.get('claims', []);
let favorites = store.get('favorites', []);
let subscriptions = store.get('subs', []);
let chatLog = store.get('chat', []);

/* 导流额度：每用户每自然日 20 次（拍板 A-5） */
const DAILY_REDIRECT_QUOTA = 20;
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function quotaState() {
  const q = store.get('quota', { date: todayKey(), used: 0 });
  if (q.date !== todayKey()) return { date: todayKey(), used: 0, remaining: DAILY_REDIRECT_QUOTA };
  return { date: q.date, used: q.used, remaining: Math.max(0, DAILY_REDIRECT_QUOTA - q.used) };
}
function consumeQuota() {
  const q = quotaState();
  q.used += 1;
  store.set('quota', q);
  return q;
}

function isClaimed(id) { return claims.some((c) => c.id === id); }
function isFavorited(id) { return favorites.includes(id); }
function isSubscribed(key) { return subscriptions.some((s) => s.target === key); }

// ============ 路由 ============
const NAV = [
  { path: '/', label: '首页' },
  { path: '/resources', label: '资源库' },
  { path: '/screen', label: '数据大屏', href: './index.html' },
  { path: '/claims', label: '领取记录' },
  { path: '/favorites', label: '我的收藏' },
  { path: '/subscriptions', label: '订阅管理' },
  { path: '/me', label: '个人中心' },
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
  const routes = {
    '/': pageHome,
    '/resources': pageResources,
    '/claims': pageClaims,
    '/favorites': pageFavorites,
    '/subscriptions': pageSubscriptions,
    '/me': pageMe,
    '/agent': pageAgent,
    '/admin': pageAdmin,
  };
  // 页面切换淡入过渡，解决跳转生硬
  $app.classList.remove('page-in');
  void $app.offsetWidth;
  (routes[path] || pageHome)($app, params);
  $app.classList.add('page-in');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ============ 交互绑定 ============
function bindClaimButtons(scope) {
  scope.querySelectorAll('[data-claim]').forEach((btn) => {
    if (btn._bound) return;
    btn._bound = true;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = Number(btn.getAttribute('data-claim'));
      const r = RESOURCES.find((x) => x.id === id);
      if (!r) return;
      if (isClaimed(id)) { toast('该资源已领取过，无需重复领取'); return; }
      claims.unshift({ id, title: r.title, platform: r.platform, claim_method: r.claim_method, quota: r.quota, time: new Date().toLocaleString('zh-CN') });
      store.set('claims', claims);
      toast(`已领取「${r.title}」，正在为你发起导流…`);
      refreshClaimUI(scope);
      // 导流：先反馈再跳转，避免"按了没反应"的生硬感
      const q = consumeQuota();
      if (q.remaining < 0) { toast('今日导流额度已用完，登录后可继续使用'); return; }
      setTimeout(() => {
        window.open(platformHome(r.platform), '_blank', 'noopener');
      }, 1100);
    });
  });
}

function bindFavoriteButtons(scope) {
  scope.querySelectorAll('[data-fav]').forEach((btn) => {
    if (btn._bound) return;
    btn._bound = true;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = Number(btn.getAttribute('data-fav'));
      if (isFavorited(id)) {
        favorites = favorites.filter((x) => x !== id);
        toast('已取消收藏');
      } else {
        favorites.unshift(id);
        toast('已加入收藏');
      }
      store.set('favorites', favorites);
      refreshFavUI(scope);
    });
  });
}

function bindSubscribeButtons(scope) {
  scope.querySelectorAll('[data-sub]').forEach((btn) => {
    if (btn._bound) return;
    btn._bound = true;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = btn.getAttribute('data-sub');
      if (isSubscribed(key)) {
        subscriptions = subscriptions.filter((s) => s.target !== key);
        toast('已取消订阅');
      } else {
        subscriptions.unshift({ target: key, type: key.includes(':') ? key.split(':')[0] : 'platform', time: new Date().toLocaleString('zh-CN') });
        toast('订阅成功，上新资源将第一时间通知你');
      }
      store.set('subs', subscriptions);
      refreshSubUI(scope);
    });
  });
}

/* 卡片整体可点进详情（领取/收藏按钮单独处理，不触发跳转） */
function bindCardClicks(scope) {
  scope.querySelectorAll('.card[data-id]').forEach((card) => {
    if (card._bound) return;
    card._bound = true;
    card.addEventListener('click', (e) => {
      if (e.target.closest('button, a, input, select')) return;
      location.hash = '#/resources?id=' + card.getAttribute('data-id');
    });
  });
}

/* 按当前数据刷新按钮状态（已领取 / 已收藏 / 已订阅） */
function refreshClaimUI(scope) {
  scope.querySelectorAll('[data-claim]').forEach((btn) => {
    const id = Number(btn.getAttribute('data-claim'));
    const on = isClaimed(id);
    btn.classList.toggle('claimed', on);
    btn.textContent = on ? '已领取' : '立即领取';
    btn.disabled = on;
  });
}
function refreshFavUI(scope) {
  scope.querySelectorAll('[data-fav]').forEach((btn) => {
    btn.classList.toggle('on', isFavorited(Number(btn.getAttribute('data-fav'))));
  });
}
function refreshSubUI(scope) {
  scope.querySelectorAll('[data-sub]').forEach((btn) => {
    const on = isSubscribed(btn.getAttribute('data-sub'));
    btn.classList.toggle('btn-orange', on);
    btn.classList.toggle('btn-ghost', !on);
    btn.textContent = on ? '已订阅' : '订阅更新';
  });
}

function bindAll(scope) {
  bindClaimButtons(scope);
  bindFavoriteButtons(scope);
  bindSubscribeButtons(scope);
  bindCardClicks(scope);
}

// ============ 页面：首页 ============
function pageHome(el) {
  el.innerHTML = `
    <section class="home">
      <div class="hero">
        <h1>全网AI资源聚合平台社区•神☯机SHENJI</h1>
        <p class="desc">聚合 LLM、生图、语音、3D 等 AI 资源，一站式检索、筛选、领取与导流跳转。覆盖 15 家主流平台，让好资源不再难找。</p>
        <div class="hero-actions">
          <a href="#/resources" class="btn btn-primary">进入资源库 →</a>
          <a href="./index.html" class="btn btn-ghost">查看数据大屏 →</a>
        </div>
      </div>
      <div class="stats">
        <div class="stat"><div class="stat-num">${PLATFORMS.length}</div><div class="stat-label">接入平台</div></div>
        <div class="stat"><div class="stat-num">${RESOURCES.length}</div><div class="stat-label">已收录资源</div></div>
        <div class="stat"><div class="stat-num">${TAG_STATS.length}</div><div class="stat-label">资源标签</div></div>
        <div class="stat"><div class="stat-num">4</div><div class="stat-label">领取方式</div></div>
      </div>
      <div class="panel"><div class="panel-pad">
        <h3>平台覆盖 <span class="panel-sub">15 家平台已接入采集与导流</span></h3>
        <div class="pf-strip">
          ${PLATFORMS.map((p) => `<span class="pf-pill cat-${p.cat === 'LLM' ? 'llm' : p.cat === '生图' ? 'img' : p.cat === '语音' ? 'voice' : p.cat === '开发工具' ? 'dev' : 'other'}"><i></i>${p.name}</span>`).join('')}
        </div>
      </div></div>
      <div class="panel"><div class="panel-pad">
        <h3>热门标签 <span class="panel-sub">点击筛选资源</span></h3>
        <div class="tag-cloud">
          ${TAG_STATS.map((t) => `<a href="#/resources?tag=${encodeURIComponent(t.tag)}" class="tag">${esc(t.tag)}<span class="tag-count">${t.count}</span></a>`).join('')}
        </div>
      </div></div>
      <div class="panel"><div class="panel-pad">
        <h3>最新收录 <span class="panel-sub">点击卡片查看详情</span></h3>
        <div class="card-list">${RESOURCES.slice(0, 4).map(resourceCard).join('')}</div>
      </div></div>
    </section>`;
  bindAll(el);
}

function resourceCard(r) {
  const badge = CLAIM_LABEL[r.claim_method] || r.claim_method;
  const claimed = isClaimed(r.id);
  const faved = isFavorited(r.id);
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
        <button class="btn btn-claim ${claimed ? 'claimed' : ''}" data-claim="${r.id}" ${claimed ? 'disabled' : ''}>${claimed ? '已领取' : '立即领取'}</button>
        <div class="card-acts">
          <button class="btn-icon ${faved ? 'on' : ''}" data-fav="${r.id}" title="收藏">★</button>
          <a class="link-detail" href="#/resources?id=${r.id}">详情 →</a>
        </div>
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
        <p class="sub">共 <b>${RESOURCES.length}</b> 条已收录资源，支持多维筛选、收藏与导流领取。</p>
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
  bindAll(box);
}

function pageResourceDetail(el, id) {
  const r = RESOURCES.find((x) => x.id === id);
  if (!r) { el.innerHTML = `<div class="state empty">资源不存在，<a href="#/resources">返回资源库</a></div>`; return; }
  const claimed = isClaimed(r.id);
  const faved = isFavorited(r.id);
  const subKey = 'platform:' + r.platform;
  const subbed = isSubscribed(subKey);
  el.innerHTML = `
    <section class="detail">
      <a href="#/resources" class="back">← 返回资源库</a>
      <div class="detail-card">
        <div class="detail-head">
          <h2>${esc(r.title)}</h2>
          <span class="badge badge-${r.claim_method}">${CLAIM_LABEL[r.claim_method]}</span>
          ${r.deadline ? `<span class="chip chip-deadline">截止 ${esc(r.deadline)}</span>` : ''}
        </div>
        <div class="detail-grid">
          <div class="detail-kv"><span>所属平台</span><b>${esc(platformName(r.platform))}</b></div>
          <div class="detail-kv"><span>平台分类</span><b>${CAT_LABEL[platformCat(r.platform)] || platformCat(r.platform)}</b></div>
          <div class="detail-kv"><span>地区</span><b>${REGION_LABEL[r.region]}</b></div>
          <div class="detail-kv"><span>领取方式</span><b>${CLAIM_LABEL[r.claim_method]}</b></div>
          <div class="detail-kv"><span>截止日期</span><b>${r.deadline || '长期有效'}</b></div>
          <div class="detail-kv"><span>风险提示</span><b style="color:${r.risk ? 'var(--orange)' : 'var(--green)'}">${r.risk ? '存在活动变更风险，领取前请核对' : '信息已核验，无风险提示'}</b></div>
        </div>
        <div class="detail-section"><h4>额度说明</h4><p>${esc(r.quota || '详见平台页面说明')}</p></div>
        <div class="detail-section"><h4>资源标签</h4><div>${r.tags.map((t) => `<span class="mini-tag">${esc(t)}</span>`).join('')}</div></div>
        <div class="detail-actions">
          <button class="btn btn-claim ${claimed ? 'claimed' : ''}" data-claim="${r.id}" ${claimed ? 'disabled' : ''}>${claimed ? '已领取' : '立即领取并导流'}</button>
          <button class="btn ${faved ? 'btn-orange' : 'btn-ghost'}" data-fav="${r.id}">${faved ? '★ 已收藏' : '☆ 收藏'}</button>
          <button class="btn ${subbed ? 'btn-orange' : 'btn-ghost'}" data-sub="${subKey}">${subbed ? '已订阅该平台' : '订阅该平台更新'}</button>
        </div>
        ${r.risk ? `<div class="risk-box">⚠ 该资源存在活动变更风险，导流后请以平台官方页面为准。</div>` : `<div class="risk-box ok">✓ 该资源信息已核验，可放心领取导流。</div>`}
        <div class="notice">演示站：领取后将模拟导流，新窗口打开「${esc(platformName(r.platform))}」官网，不会执行真实领取。</div>
      </div>
    </section>`;
  bindAll(el);
}

function platformCat(key) {
  const p = PLATFORMS.find((x) => x.key === key);
  return p ? p.cat : '';
}

// ============ 页面：领取记录 ============
function pageClaims(el) {
  el.innerHTML = `
    <section class="claims">
      <div class="page-head"><h2>领取记录</h2><p class="sub">共 <b>${claims.length}</b> 条领取记录，数据保存在本机浏览器。</p></div>
      <div>${claims.length ? claims.map((c) => `
        <div class="claim-row">
          <div><b>${esc(c.title)}</b><div class="claim-meta">${esc(platformName(c.platform))} · ${CLAIM_LABEL[c.claim_method]} · ${c.time}</div></div>
          <span class="badge badge-success">已领取</span>
        </div>`).join('') : `<div class="state empty">还没有领取记录，<a href="#/resources">去资源库看看</a>。</div>`}</div>
    </section>`;
}

// ============ 页面：我的收藏 ============
function pageFavorites(el) {
  const list = favorites.map((id) => RESOURCES.find((r) => r.id === id)).filter(Boolean);
  el.innerHTML = `
    <section class="favorites">
      <div class="page-head"><h2>我的收藏</h2><p class="sub">共 <b>${list.length}</b> 个收藏资源，可随时取消或直接领取。</p></div>
      <div>${list.length ? `<div class="card-list">${list.map(resourceCard).join('')}</div>` : `<div class="state empty">还没有收藏，在资源卡片或详情页点 ★ 即可收藏。</div>`}</div>
    </section>`;
  bindAll(el);
}

// ============ 页面：订阅管理 ============
function pageSubscriptions(el) {
  el.innerHTML = `
    <section class="subs">
      <div class="page-head"><h2>订阅管理</h2><p class="sub">订阅平台后，该平台上新资源将第一时间推送，共 <b>${subscriptions.length}</b> 个订阅。</p></div>
      <div class="panel"><div class="panel-pad">
        <h3>可订阅平台</h3>
        <div class="pf-strip">
          ${PLATFORMS.map((p) => {
            const key = 'platform:' + p.key;
            const on = isSubscribed(key);
            return `<button class="btn ${on ? 'btn-orange' : 'btn-ghost'}" data-sub="${key}">${on ? '已订阅' : p.name}</button>`;
          }).join('')}
        </div>
      </div></div>
      <div class="panel"><div class="panel-pad">
        <h3>已订阅 <span class="panel-sub">${subscriptions.length} 个</span></h3>
        ${subscriptions.length ? subscriptions.map((s) => {
          const name = s.type === 'platform' ? platformName(s.target.split(':')[1]) : s.target.split(':')[1];
          return `<div class="claim-row">
            <div><b>${esc(name)}</b><div class="claim-meta">${s.type === 'platform' ? '平台订阅' : '标签订阅'} · 订阅于 ${s.time}</div></div>
            <button class="btn btn-ghost" data-sub="${s.target}">取消订阅</button>
          </div>`;
        }).join('') : `<div class="empty-line">暂无订阅，点击上方平台按钮即可订阅。</div>`}
      </div></div>
    </section>`;
  bindSubscribeButtons(el);
}

// ============ 页面：个人中心 ============
function pageMe(el) {
  const q = quotaState();
  const qPct = Math.min(100, (q.used / DAILY_REDIRECT_QUOTA) * 100);
  el.innerHTML = `
    <section class="me">
      <div class="page-head"><h2>个人中心</h2><p class="sub">领取、收藏、订阅与导流额度一览。</p></div>
      <div class="panel"><div class="panel-pad">
        <h3>导流额度 <span class="panel-sub">每自然日 ${DAILY_REDIRECT_QUOTA} 次（拍板 A-5）</span></h3>
        <div class="quota-line">
          <span>今日已用 ${q.used} / ${DAILY_REDIRECT_QUOTA}</span>
          <div class="quota-bar"><div class="quota-fill ${qPct > 80 ? 'hot' : ''}" style="width:${qPct}%"></div></div>
          <span>剩余 ${q.remaining} 次</span>
        </div>
      </div></div>
      <div class="admin-cards">
        <div class="mini-stat"><b>${claims.length}</b><span>已领取</span></div>
        <div class="mini-stat"><b>${favorites.length}</b><span>已收藏</span></div>
        <div class="mini-stat"><b>${subscriptions.length}</b><span>已订阅</span></div>
        <div class="mini-stat"><b>${q.remaining}</b><span>导流剩余</span></div>
      </div>
      <div class="panel"><div class="panel-pad">
        <h3>快捷入口</h3>
        <div class="detail-actions">
          <a class="btn btn-primary" href="#/claims">领取记录</a>
          <a class="btn btn-ghost" href="#/favorites">我的收藏</a>
          <a class="btn btn-ghost" href="#/subscriptions">订阅管理</a>
          <a class="btn btn-ghost" href="#/resources">去资源库</a>
        </div>
      </div></div>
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
      <div class="screen-head"><h2>运营数据大屏</h2><span class="screen-tag">演示数据 · 完整大屏见顶部「数据大屏」入口</span></div>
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
        <div class="screen-card chart-card"><div class="panel-pad">
          <h4>领取方式分布</h4>
          <div class="bars">
            ${Object.entries(CLAIM_LABEL).map(([k, v]) => `
              <div class="bar-row">
                <span class="bar-label">${v}</span>
                <div class="bar-track"><div class="bar-fill" style="width:${(methodCount[k] / maxMethod) * 100}%"></div></div>
                <span class="bar-num">${methodCount[k]}</span>
              </div>`).join('')}
          </div>
        </div></div>
        <div class="screen-card chart-card"><div class="panel-pad">
          <h4>资源地区分布</h4>
          <div class="donut-wrap">
            <div class="donut" style="background:conic-gradient(var(--blue) 0 ${(regionCount.domestic / RESOURCES.length) * 100}%, var(--orange) ${(regionCount.domestic / RESOURCES.length) * 100}% 100%)">
              <div class="donut-hole"><b>${RESOURCES.length}</b><span>总计</span></div>
            </div>
            <div class="legend">
              <div><i class="dot blue"></i>国内 <b>${regionCount.domestic}</b></div>
              <div><i class="dot gold"></i>海外 <b>${regionCount.overseas}</b></div>
            </div>
          </div>
        </div></div>
        <div class="screen-card chart-card wide"><div class="panel-pad">
          <h4>平台资源覆盖（Top）</h4>
          <div class="platform-grid">
            ${PLATFORMS.slice(0, 10).map((p) => {
              const c = RESOURCES.filter((r) => r.platform === p.key).length;
              return `<div class="pf-cell"><span>${p.name}</span><b class="${c ? 'has' : ''}">${c}</b></div>`;
            }).join('')}
          </div>
        </div></div>
      </div>
    </section>`;
}

// ============ 页面：AI 助手 ============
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
    const botMsg = { role: 'bot', text: agentReply(q) };
    chatLog.push(botMsg);
    store.set('chat', chatLog);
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
let adminTab = 'resources';
function pageAdmin(el) {
  const tabs = [
    ['resources', '资源审核'],
    ['collect', '采集任务'],
    ['redirect', '导流审计'],
  ];
  const collectTasks = [
    { id: 'T-2401', platform: 'deepseek', status: 'success', time: '今日 02:00' },
    { id: 'T-2402', platform: 'siliconflow', status: 'running', time: '进行中' },
    { id: 'T-2403', platform: 'zhipu', status: 'failed', time: '今日 03:10' },
  ];
  const auditRows = [
    { platform: 'deepseek', target: 'platform.deepseek.com', user: '演示用户', ip: '127.0.0.1', status: 'success' },
    { platform: 'kimi', target: 'platform.moonshot.cn', user: '演示用户', ip: '127.0.0.1', status: 'success' },
    { platform: 'zhipu', target: 'open.bigmodel.cn', user: '演示用户', ip: '127.0.0.1', status: 'failed' },
  ];
  el.innerHTML = `
    <section class="admin">
      <div class="page-head"><h2>管理后台</h2><p class="sub">资源审核 · 采集任务 · 导流审计（演示视图）</p></div>
      <div class="admin-cards">
        <div class="mini-stat"><b>${RESOURCES.length}</b><span>资源总数</span></div>
        <div class="mini-stat"><b>${RESOURCES.length}</b><span>已发布</span></div>
        <div class="mini-stat"><b>0</b><span>待审核</span></div>
        <div class="mini-stat"><b>15</b><span>采集平台</span></div>
      </div>
      <div class="filters" style="margin-bottom:14px">
        ${tabs.map(([k, label]) => `<button class="btn ${adminTab === k ? 'btn-orange' : 'btn-ghost'}" data-tab="${k}">${label}</button>`).join('')}
      </div>
      <div id="adminBody"></div>
    </section>`;
  el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    adminTab = b.getAttribute('data-tab');
    pageAdmin(el);
  }));
  const body = document.getElementById('adminBody');
  if (adminTab === 'resources') {
    body.innerHTML = `
      <div class="panel"><div class="panel-pad">
        <h3>资源列表 <span class="panel-sub">全部已发布</span></h3>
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
      </div></div>`;
  } else if (adminTab === 'collect') {
    const statusBadge = { success: 'badge-success', running: 'badge-code', failed: 'badge-points' };
    const statusText = { success: '采集成功', running: '采集中', failed: '采集失败' };
    body.innerHTML = `
      <div class="panel"><div class="panel-pad">
        <h3>采集任务 <span class="panel-sub">L1 接口直采 · T+1 调度</span></h3>
        <table class="table">
          <thead><tr><th>任务 ID</th><th>平台</th><th>调度时间</th><th>状态</th></tr></thead>
          <tbody>
            ${collectTasks.map((t) => `<tr>
              <td>${t.id}</td><td>${esc(platformName(t.platform))}</td><td>${t.time}</td>
              <td><span class="badge ${statusBadge[t.status]}">${statusText[t.status]}</span></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div></div>`;
  } else {
    body.innerHTML = `
      <div class="panel"><div class="panel-pad">
        <h3>导流审计 <span class="panel-sub">HMAC 验签 · 成功/失败均落账</span></h3>
        <table class="table">
          <thead><tr><th>平台</th><th>目标地址</th><th>用户</th><th>IP</th><th>状态</th></tr></thead>
          <tbody>
            ${auditRows.map((a) => `<tr>
              <td>${esc(platformName(a.platform))}</td><td style="font-family:Consolas,monospace;font-size:12px">${a.target}</td>
              <td>${a.user}</td><td style="font-family:Consolas,monospace">${a.ip}</td>
              <td><span class="badge ${a.status === 'success' ? 'badge-success' : 'badge-points'}">${a.status === 'success' ? '跳转成功' : '已拦截'}</span></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div></div>`;
  }
}

// ============ 启动 ============
document.getElementById('userBtn').addEventListener('click', () => {
  location.hash = '#/me';
});
window.addEventListener('hashchange', route);
route();
