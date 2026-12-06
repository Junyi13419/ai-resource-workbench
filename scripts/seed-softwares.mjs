#!/usr/bin/env node
/**
 * 软件大全板块种子数据录入脚本
 *
 * 用途：向生产库 software 表录入一批真实软件种子数据（覆盖 8 个品类），
 *       走正规流程：POST /api/v1/admin/softwares 创建（默认 pending_review）→
 *       POST /api/v1/admin/softwares/:id/review 审核通过（published）上前台。
 *
 * 用法：
 *   NODE_OPTIONS= node scripts/seed-softwares.mjs
 *   # 或显式指定：ARW_API_BASE=http://127.0.0.1:3300 ADMIN_TOKEN=xxx node scripts/seed-softwares.mjs
 *
 * 幂等：脚本先拉取后台全量软件列表，已存在的名称自动跳过，可重复运行。
 * 环境变量：
 *   ARW_API_BASE   本机后端地址（默认 http://127.0.0.1:3300）
 *   ADMIN_TOKEN    后台令牌（默认从 backend/.env.production 读取 ADMIN_TOKEN）
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const API = (process.env.ARW_API_BASE || 'http://127.0.0.1:3300').replace(/\/$/, '');

/** 从 backend/.env.production 提取 ADMIN_TOKEN（允许环境变量覆盖） */
function loadAdminToken() {
  if (process.env.ADMIN_TOKEN) return process.env.ADMIN_TOKEN;
  const envPath = join(ROOT, 'backend', '.env.production');
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*ADMIN_TOKEN\s*=\s*(\S+)\s*$/);
    if (m) return m[1];
  }
  throw new Error('未找到 ADMIN_TOKEN（环境变量或 backend/.env.production）');
}

const ADMIN_TOKEN = loadAdminToken();

// ============ 种子数据：24 款真实软件，覆盖 8 个品类 ============
const SEEDS = [
  // —— 办公 ——
  { name: 'LibreOffice', alias: 'LO', category: 'office', license: 'open_source', official_url: 'https://www.libreoffice.org',
    description: '开源办公套件，覆盖文档、表格、演示等组件，兼容主流 Office 文件格式，支持多平台使用。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费开源', tags: ['开源', '跨平台', '办公套件'] },
  { name: 'OnlyOffice', alias: '', category: 'office', license: 'freemium', official_url: 'https://www.onlyoffice.com',
    description: '在线协作办公套件，支持多人实时编辑文档、表格与演示，可自托管部署。',
    platforms: ['Web', 'Windows', 'Linux'], price_desc: '免费版可用，进阶功能付费', tags: ['在线协作', '自托管'] },
  { name: 'WPS Office', alias: '', category: 'office', license: 'freemium', official_url: 'https://www.wps.cn',
    description: '国产办公软件，提供文档、表格、演示组件，支持多端同步与云文档协作。',
    platforms: ['Windows', 'macOS', 'Linux', 'Android', 'iOS'], price_desc: '免费版可用，会员增值', tags: ['国产', '多端同步', '云文档'] },
  // —— 设计 ——
  { name: 'GIMP', alias: '', category: 'design', license: 'open_source', official_url: 'https://www.gimp.org',
    description: '开源图像编辑软件，支持图层、蒙版、滤镜与插件扩展，可替代商业修图工具。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费开源', tags: ['开源', '图像编辑', '修图'] },
  { name: 'Inkscape', alias: '', category: 'design', license: 'open_source', official_url: 'https://inkscape.org',
    description: '开源矢量图形编辑工具，支持 SVG 全流程制作，适用于插画与图标设计。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费开源', tags: ['开源', '矢量图形', 'SVG'] },
  { name: 'Figma', alias: '', category: 'design', license: 'freemium', official_url: 'https://www.figma.com',
    description: '在线协作设计工具，支持界面设计、原型制作与团队实时协同评审。',
    platforms: ['Web', 'Windows', 'macOS'], price_desc: '免费版可用，团队功能付费', tags: ['在线设计', '原型', '团队协作'] },
  // —— 开发 ——
  { name: 'Visual Studio Code', alias: 'VS Code', category: 'dev', license: 'freemium', official_url: 'https://code.visualstudio.com',
    description: '轻量级代码编辑器，内置调试、Git 与终端，插件生态覆盖全语言开发。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费，扩展部分付费', tags: ['编辑器', '插件生态', '调试'] },
  { name: 'Postman', alias: '', category: 'dev', license: 'freemium', official_url: 'https://www.postman.com',
    description: 'API 调试与协作平台，支持接口请求编排、自动化测试与团队共享。',
    platforms: ['Web', 'Windows', 'macOS', 'Linux'], price_desc: '免费版可用，团队功能付费', tags: ['API', '接口调试', '自动化测试'] },
  { name: 'Git', alias: '', category: 'dev', license: 'free', official_url: 'https://git-scm.com',
    description: '分布式版本控制系统，团队协作开发与代码管理的基础设施。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费', tags: ['版本控制', '协作开发'] },
  // —— AI ——
  { name: 'Ollama', alias: '', category: 'ai', license: 'open_source', official_url: 'https://ollama.com',
    description: '本地一键运行大模型的开源工具，支持主流开源模型拉取与对话调试。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费开源', tags: ['开源', '本地大模型', '离线'] },
  { name: 'Stable Diffusion', alias: 'SD', category: 'ai', license: 'open_source', official_url: 'https://stability.ai',
    description: '开源图像生成模型，可本地部署，支持文生图、图生图与模型微调。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费开源', tags: ['开源', '文生图', '本地部署'] },
  { name: 'LM Studio', alias: '', category: 'ai', license: 'freemium', official_url: 'https://lmstudio.ai',
    description: '桌面端本地大模型运行与调试工具，内置模型市场与 OpenAI 兼容接口。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费版可用', tags: ['本地大模型', '桌面端', 'OpenAI 兼容'] },
  // —— 影音 ——
  { name: 'OBS Studio', alias: 'OBS', category: 'media', license: 'open_source', official_url: 'https://obsproject.com',
    description: '开源直播与录屏软件，支持多场景切换、多来源叠加与音频混音。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费开源', tags: ['开源', '直播', '录屏'] },
  { name: 'VLC media player', alias: 'VLC', category: 'media', license: 'open_source', official_url: 'https://www.videolan.org',
    description: '开源多媒体播放器，支持全格式本地与在线视频播放，无需额外解码包。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费开源', tags: ['开源', '播放器', '全格式'] },
  { name: 'Audacity', alias: '', category: 'media', license: 'open_source', official_url: 'https://www.audacityteam.org',
    description: '开源音频编辑软件，支持录音、多轨编辑与效果处理。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费开源', tags: ['开源', '音频编辑', '录音'] },
  // —— 系统工具 ——
  { name: '7-Zip', alias: '', category: 'system_tool', license: 'open_source', official_url: 'https://www.7-zip.org',
    description: '开源压缩软件，支持 7z、zip、rar 等主流压缩格式，压缩率高。',
    platforms: ['Windows'], price_desc: '免费开源', tags: ['开源', '压缩', '解压缩'] },
  { name: 'Microsoft PowerToys', alias: '', category: 'system_tool', license: 'free', official_url: 'https://learn.microsoft.com/windows/powertoys',
    description: '系统增强工具集，提供窗口管理、颜色拾取、快捷键启动等桌面效率功能。',
    platforms: ['Windows'], price_desc: '免费', tags: ['系统增强', '效率工具', '桌面'] },
  { name: 'Flow Launcher', alias: '', category: 'system_tool', license: 'free', official_url: 'https://flowlauncher.com',
    description: '开源开始菜单与快捷启动工具，支持插件扩展与全局搜索。',
    platforms: ['Windows'], price_desc: '免费', tags: ['开源', '启动器', '全局搜索'] },
  // —— 教育 ——
  { name: 'GeoGebra', alias: '', category: 'edu', license: 'freemium', official_url: 'https://www.geogebra.org',
    description: '数学教学动态几何软件，覆盖几何、代数、统计的可视化探究学习。',
    platforms: ['Web', 'Windows', 'macOS', 'Linux', 'Android', 'iOS'], price_desc: '基础免费，进阶付费', tags: ['数学', '动态几何', '可视化'] },
  { name: 'Desmos', alias: '', category: 'edu', license: 'free', official_url: 'https://www.desmos.com',
    description: '在线函数与几何图形可视化学习工具，适合课堂演示与自主探究。',
    platforms: ['Web', 'Android', 'iOS'], price_desc: '免费', tags: ['函数', '几何', '在线学习'] },
  { name: 'Anki', alias: '', category: 'edu', license: 'freemium', official_url: 'https://apps.ankiweb.net',
    description: '记忆卡片复习软件，基于间隔重复算法，高效管理长期记忆。',
    platforms: ['Windows', 'macOS', 'Linux', 'Android', 'iOS'], price_desc: '桌面免费，移动端付费', tags: ['记忆卡片', '间隔重复', '复习'] },
  // —— 其他 ——
  { name: 'Obsidian', alias: '', category: 'other', license: 'freemium', official_url: 'https://obsidian.md',
    description: '本地优先的笔记软件，支持双向链接与知识库组织，数据存储在本地。',
    platforms: ['Windows', 'macOS', 'Linux', 'Android', 'iOS'], price_desc: '个人免费，商用付费', tags: ['笔记', '双向链接', '本地优先'] },
  { name: 'KeePassXC', alias: '', category: 'other', license: 'open_source', official_url: 'https://keepassxc.org',
    description: '开源离线密码管理器，本地加密存储密码，支持自动填充与浏览器集成。',
    platforms: ['Windows', 'macOS', 'Linux', 'Android', 'iOS'], price_desc: '免费开源', tags: ['开源', '密码管理', '离线'] },
  { name: 'Zotero', alias: '', category: 'other', license: 'open_source', official_url: 'https://www.zotero.org',
    description: '开源文献管理软件，支持文献收集、整理、标注与参考文献自动生成。',
    platforms: ['Windows', 'macOS', 'Linux'], price_desc: '免费开源', tags: ['开源', '文献管理', '学术'] },
];

async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', 'X-Admin-Token': ADMIN_TOKEN, ...(opts.headers || {}) };
  const res = await fetch(API + path, { ...opts, headers, cache: 'no-store' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status} ${body.error || ''}`);
  return body;
}

async function main() {
  console.log(`[1/3] 校验后台令牌并拉取已有软件 ...`);
  const existing = await api('/api/v1/admin/softwares?pageSize=100');
  const knownNames = new Set((existing.softwares || existing.items || []).map((s) => s.name));
  console.log(`      已有软件 ${knownNames.size} 条`);

  let created = 0;
  let skipped = 0;
  let failed = 0;

  console.log('[2/3] 创建并发布种子软件 ...');
  for (const seed of SEEDS) {
    if (knownNames.has(seed.name)) { skipped++; continue; }
    try {
      const payload = {
        name: seed.name, alias: seed.alias || null, category: seed.category,
        description: seed.description, platforms: seed.platforms,
        license: seed.license, price_desc: seed.price_desc || null,
        official_url: seed.official_url, tags: seed.tags, source: 'manual',
      };
      const created1 = await api('/api/v1/admin/softwares', { method: 'POST', body: JSON.stringify(payload) });
      const id = created1.software?.id;
      if (!id) throw new Error('创建成功但未返回 id');
      const reviewed = await api(`/api/v1/admin/softwares/${id}/review`, {
        method: 'POST', body: JSON.stringify({ action: 'approve' }),
      });
      if (!reviewed.ok) throw new Error(`审核未通过：${reviewed.error || '未知原因'}`);
      created++;
      knownNames.add(seed.name);
      console.log(`      ✓ #${id} ${seed.name}（${seed.category}）已发布`);
    } catch (err) {
      failed++;
      console.error(`      ✗ ${seed.name} 失败：${err.message}`);
    }
  }

  console.log('[3/3] 校验前台可见性 ...');
  const pub = await api('/api/v1/softwares?pageSize=1');
  console.log(`      前台已发布软件总数：${pub.total}`);

  console.log(`完成：新建发布 ${created} 条，跳过 ${skipped} 条，失败 ${failed} 条。`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('种子录入失败：', err.message);
  process.exit(1);
});
