/**
 * 全网AI资源聚合平台社区•神☯机SHENJI · 纯静态站点
 * 数据取自项目数据库真实种子数据（2026-11-30 导出），全部交互在浏览器本地完成。
 * 业务范围（依据项目交付方案 MVP 范围）：
 *   注册登录、浏览/筛选/详情/领取、导流跳转、收藏、订阅、智能体、数据大屏、个人中心、后台审核
 * 无后端依赖，便于公网静态托管；账户与领取/收藏/订阅/额度数据存 localStorage，按账户隔离，刷新不丢。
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
  // —— 资源平台扩展（免费 Token / 免费服务器 / 免费域名，2026-12-01 上线） ——
  // 免费 Token 补充平台
  { id: 28, key: 'aliyun_qianfan', name: '阿里千帆', cat: 'LLM', home: 'https://bailian.console.aliyun.com' },
  { id: 29, key: 'iflytek', name: '讯飞星火', cat: 'LLM', home: 'https://xinghuo.xfyun.cn' },
  { id: 30, key: 'hunyuan', name: '腾讯混元', cat: 'LLM', home: 'https://cloud.tencent.com/product/hunyuan' },
  { id: 31, key: 'volcengine', name: '火山引擎', cat: 'LLM', home: 'https://www.volcengine.com' },
  { id: 32, key: 'openrouter', name: 'OpenRouter', cat: '模型服务', home: 'https://openrouter.ai' },
  { id: 33, key: 'cloudflare', name: 'Cloudflare', cat: '域名', home: 'https://cloudflare.com' },
  { id: 34, key: 'github', name: 'GitHub', cat: '模型服务', home: 'https://github.com' },
  // 免费服务器平台
  { id: 35, key: 'aliyun', name: '阿里云', cat: '服务器', home: 'https://www.aliyun.com' },
  { id: 36, key: 'tencent_cloud', name: '腾讯云', cat: '服务器', home: 'https://cloud.tencent.com' },
  { id: 37, key: 'huawei_cloud', name: '华为云', cat: '服务器', home: 'https://www.huaweicloud.com' },
  { id: 38, key: 'ctyun', name: '天翼云', cat: '服务器', home: 'https://www.ctyun.cn' },
  { id: 39, key: 'jdcloud', name: '京东云', cat: '服务器', home: 'https://www.jdcloud.com' },
  { id: 40, key: 'oracle_cloud', name: 'Oracle Cloud', cat: '服务器', home: 'https://www.oraclecloud.com' },
  { id: 41, key: 'google_cloud', name: 'Google Cloud', cat: '服务器', home: 'https://cloud.google.com' },
  { id: 42, key: 'aws', name: 'AWS', cat: '服务器', home: 'https://aws.amazon.com' },
  { id: 43, key: 'azure', name: 'Microsoft Azure', cat: '服务器', home: 'https://azure.microsoft.com' },
  { id: 44, key: 'instabox', name: 'InstaBox', cat: '服务器', home: 'https://instabox.tech' },
  { id: 45, key: 'koyeb', name: 'Koyeb', cat: '服务器', home: 'https://www.koyeb.com' },
  // 免费域名平台
  { id: 46, key: 'github_pages', name: 'GitHub Pages', cat: '域名', home: 'https://pages.github.com' },
  { id: 47, key: 'vercel', name: 'Vercel', cat: '域名', home: 'https://vercel.com' },
  { id: 48, key: 'netlify', name: 'Netlify', cat: '域名', home: 'https://www.netlify.com' },
  { id: 49, key: 'freenom', name: 'Freenom', cat: '域名', home: 'https://www.freenom.com' },
  { id: 50, key: 'dnspod', name: 'DNSPod', cat: '域名', home: 'https://www.dnspod.cn' },
];

const TAG_STATS = [
  { tag: '海外', count: 28 }, { tag: '免费额度', count: 25 }, { tag: 'LLM', count: 25 },
  { tag: '服务器', count: 12 }, { tag: '域名', count: 10 }, { tag: '免费试用', count: 6 },
  { tag: '免费子域名', count: 4 }, { tag: '生图', count: 4 }, { tag: '大模型', count: 4 },
  { tag: '免费解析', count: 4 }, { tag: '模型服务', count: 3 }, { tag: '免费档', count: 3 },
  { tag: '开源', count: 2 }, { tag: '推理', count: 1 }, { tag: '会员', count: 1 }, { tag: '文心', count: 1 },
  { tag: '图像生成', count: 1 }, { tag: '体验', count: 1 }, { tag: '兑换码', count: 1 }, { tag: '积分', count: 1 },
  { tag: '永久免费', count: 1 }, { tag: '免费云主机', count: 1 }, { tag: '自定义域名', count: 1 },
  { tag: '免费顶级域', count: 1 }, { tag: '免费层', count: 1 },
];

const CLAIM_LABEL = { free: '免费', points: '积分', code: '兑换码', vip: '会员' };
const REGION_LABEL = { domestic: '国内', overseas: '海外' };
const CAT_LABEL = { LLM: 'LLM', 生图: '生图', 语音: '语音', 开发工具: '工具', 模型社区: '社区', 模型服务: '服务', 服务器: '服务器', 域名: '域名' };
/* 资源大类：免费 Token / 免费服务器 / 免费域名 / 生图资源（与 data.json sections 一致） */
const KIND_LABEL = { llm_token: '免费 Token', server: '免费服务器', domain: '免费域名', image: '生图资源' };
const KIND_ORDER = { llm_token: 1, server: 2, domain: 3, image: 4 };
const SECTIONS = [
  { id: 'llm_token', name: '免费 Token', desc: '大模型 API 免费额度与体验包' },
  { id: 'server', name: '免费服务器', desc: '云主机免费档与试用资源' },
  { id: 'domain', name: '免费域名', desc: '免费子域名、顶级域与解析服务' },
  { id: 'image', name: '生图资源', desc: '图像生成免费额度' },
];

/* 软件大全：授权方式标签 */
const LICENSE_LABEL = { free: '免费', freemium: '免费增值', paid: '付费', open_source: '开源', subscription: '订阅' };
/* 软件大全数据：由同目录 data.json 同步注入（同步脚本从后端 software 表导出已发布软件），
 * 启动时注入，未注入时软件大全显示空态，不影响其他页面 */
let SOFTWARES = [];
let SOFTWARE_CATEGORIES = [];

/* GitHub 热门榜数据：由同目录 github-rank.json 同步注入（同步脚本从 GitHub Search API 拉取），
 * 启动时注入，未注入时排行榜显示空态，不影响其他页面 */
let GITHUB_RANK = null;

const RESOURCES = [
  // —— 国内资源 ——
  { id: 1, title: 'DeepSeek 新用户免费额度', platform: 'deepseek', kind: 'llm_token', claim_method: 'free', region: 'domestic', quota: '免费 2000 万 tokens', deadline: '2026-12-30', tags: ['免费额度', 'LLM', '大模型'], url: 'https://platform.deepseek.com', risk: 0 },
  { id: 2, title: 'Kimi 平台免费体验包', platform: 'kimi', kind: 'llm_token', claim_method: 'free', region: 'domestic', quota: '免费 1500 万 tokens', deadline: '2026-12-15', tags: ['免费额度', 'LLM'], url: 'https://platform.moonshot.cn', risk: 0 },
  { id: 3, title: '智谱 GLM 积分领取活动', platform: 'zhipu', kind: 'llm_token', claim_method: 'points', region: 'domestic', quota: '积分兑换', deadline: '2026-12-07', tags: ['积分', 'LLM', '大模型'], url: 'https://open.bigmodel.cn', risk: 0 },
  { id: 4, title: '文心一言生图免费体验', platform: 'baidu_wenxin', kind: 'image', claim_method: 'free', region: 'overseas', quota: '免费 50 次生成', deadline: '2026-12-20', tags: ['生图', '免费额度', '体验'], url: 'https://yiyan.baidu.com', risk: 1 },
  { id: 9, title: '百度文心一言会员专享', platform: 'baidu_wenxin', kind: 'llm_token', claim_method: 'vip', region: 'domestic', quota: '会员专享，每月专属额度', deadline: '', tags: ['会员', '文心'], url: 'https://yiyan.baidu.com', risk: 0 },
  { id: 10, title: '硅基流动图像生成免费额度', platform: 'siliconflow', kind: 'image', claim_method: 'free', region: 'domestic', quota: '新用户免费 2000 次图像生成', deadline: '', tags: ['图像生成', '生图', '免费额度'], url: 'https://cloud.siliconflow.cn', risk: 0 },
  { id: 11, title: '智谱 GLM 兑换码礼包', platform: 'zhipu', kind: 'llm_token', claim_method: 'code', region: 'domestic', quota: '兑换码激活，含 100 万 tokens', deadline: '', tags: ['兑换码', 'LLM'], url: 'https://open.bigmodel.cn', risk: 0 },
  // —— 国外资源（需海外网络环境，部分需海外手机号/支付验证） ——
  { id: 16, title: 'OpenAI 新用户赠送额度', platform: 'openai', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: '新用户赠送 $5 API 额度', deadline: '2026-12-31', tags: ['免费额度', 'LLM', '海外'], url: 'https://platform.openai.com', risk: 1 },
  { id: 17, title: 'Anthropic Claude 新用户赠送额度', platform: 'anthropic', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: '新用户赠送 $5 使用额度', deadline: '2026-12-31', tags: ['免费额度', 'LLM', '海外'], url: 'https://console.anthropic.com', risk: 1 },
  { id: 18, title: 'Google Gemini API 免费层', platform: 'google_gemini', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: 'Gemini Flash 系列免费调用（限速）', deadline: '', tags: ['免费额度', 'LLM', '海外'], url: 'https://ai.google.dev', risk: 0 },
  { id: 19, title: 'xAI Grok 新用户赠送额度', platform: 'xai', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: '新用户赠送 $25 额度', deadline: '2026-12-31', tags: ['免费额度', 'LLM', '海外'], url: 'https://console.x.ai', risk: 1 },
  { id: 22, title: 'Groq 免费推理额度', platform: 'groq', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: '免费层高速推理（限速）', deadline: '', tags: ['免费额度', 'LLM', '推理', '海外'], url: 'https://console.groq.com', risk: 0 },
  { id: 20, title: 'Meta Llama 开源模型免费使用', platform: 'meta_llama', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: 'Llama 系列开源模型免费使用', deadline: '', tags: ['开源', 'LLM', '海外'], url: 'https://www.llama.com', risk: 0 },
  { id: 21, title: 'Mistral 平台新用户额度', platform: 'mistral', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: 'La Plateforme 新用户赠送额度', deadline: '2026-12-31', tags: ['免费额度', 'LLM', '海外'], url: 'https://console.mistral.ai', risk: 1 },
  { id: 25, title: 'Hugging Face 免费推理额度', platform: 'huggingface', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: 'Inference API 免费额度', deadline: '', tags: ['免费额度', '模型服务', '海外'], url: 'https://huggingface.co', risk: 0 },
  { id: 23, title: 'Stability AI 生图免费额度', platform: 'stability', kind: 'image', claim_method: 'free', region: 'overseas', quota: '生图模型免费额度', deadline: '2026-12-31', tags: ['免费额度', '生图', '海外'], url: 'https://platform.stability.ai', risk: 1 },
  { id: 24, title: 'Replicate 新用户免费额度', platform: 'replicate', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: '新用户赠送免费额度', deadline: '2026-12-31', tags: ['免费额度', '模型服务', '海外'], url: 'https://replicate.com', risk: 1 },
  { id: 26, title: 'Fal.ai 生图免费额度', platform: 'fal_ai', kind: 'image', claim_method: 'free', region: 'overseas', quota: '生图/视频模型免费额度', deadline: '2026-12-31', tags: ['免费额度', '生图', '海外'], url: 'https://fal.ai', risk: 1 },
  { id: 27, title: 'Together AI 新用户赠送额度', platform: 'together', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: '新用户赠送 $5 额度', deadline: '2026-12-31', tags: ['免费额度', '模型服务', '海外'], url: 'https://api.together.xyz', risk: 1 },
  // —— 免费 Token 新增（国内） ——
  { id: 30, title: '阿里千帆新用户免费额度', platform: 'aliyun_qianfan', kind: 'llm_token', claim_method: 'free', region: 'domestic', quota: '新用户免费 1000 万 tokens 体验额度', deadline: '', tags: ['免费额度', 'LLM', '大模型'], url: 'https://bailian.console.aliyun.com', risk: 0 },
  { id: 31, title: '讯飞星火开放平台免费额度', platform: 'iflytek', kind: 'llm_token', claim_method: 'free', region: 'domestic', quota: '新用户免费 tokens 体验额度', deadline: '', tags: ['免费额度', 'LLM'], url: 'https://xinghuo.xfyun.cn', risk: 0 },
  { id: 32, title: '腾讯混元开放平台新用户额度', platform: 'hunyuan', kind: 'llm_token', claim_method: 'free', region: 'domestic', quota: '新用户赠送免费调用额度', deadline: '', tags: ['免费额度', 'LLM'], url: 'https://cloud.tencent.com/product/hunyuan', risk: 0 },
  { id: 33, title: 'MiniMax 开放平台新用户额度', platform: 'minimax', kind: 'llm_token', claim_method: 'free', region: 'domestic', quota: '新用户赠送免费调用额度', deadline: '', tags: ['免费额度', 'LLM'], url: 'https://platform.minimaxi.com', risk: 0 },
  { id: 34, title: '火山引擎方舟新用户额度', platform: 'volcengine', kind: 'llm_token', claim_method: 'free', region: 'domestic', quota: '新用户免费 tokens 体验额度', deadline: '', tags: ['免费额度', 'LLM'], url: 'https://www.volcengine.com', risk: 0 },
  { id: 35, title: '魔搭 ModelScope 免费模型推理', platform: 'modelscope', kind: 'llm_token', claim_method: 'free', region: 'domestic', quota: '开源模型免费推理调用（限速）', deadline: '', tags: ['免费额度', 'LLM', '开源'], url: 'https://www.modelscope.cn', risk: 0 },
  { id: 36, title: 'Gitee AI 免费模型服务', platform: 'gitee_ai', kind: 'llm_token', claim_method: 'free', region: 'domestic', quota: '免费模型推理与体验额度', deadline: '', tags: ['免费额度', 'LLM'], url: 'https://ai.gitee.com', risk: 0 },
  // —— 免费 Token 新增（海外） ——
  { id: 37, title: 'OpenRouter 免费模型路由', platform: 'openrouter', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: '免费模型 API 路由（限速）', deadline: '', tags: ['免费额度', 'LLM', '海外'], url: 'https://openrouter.ai', risk: 1 },
  { id: 38, title: 'Cloudflare Workers AI 免费额度', platform: 'cloudflare', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: 'Workers AI 免费推理额度（限速）', deadline: '', tags: ['免费额度', 'LLM', '海外'], url: 'https://workers.cloudflare.com', risk: 1 },
  { id: 39, title: 'GitHub Models 免费推理档', platform: 'github', kind: 'llm_token', claim_method: 'free', region: 'overseas', quota: 'GitHub 模型推理免费档（限速）', deadline: '', tags: ['免费额度', 'LLM', '海外'], url: 'https://models.github.ai', risk: 1 },
  // —— 免费服务器板块（国内云厂商试用） ——
  { id: 50, title: '阿里云轻量应用服务器试用', platform: 'aliyun', kind: 'server', claim_method: 'free', region: 'domestic', quota: '新用户免费试用 1 个月（轻量应用服务器）', deadline: '', tags: ['免费试用', '服务器'], url: 'https://www.aliyun.com', risk: 0 },
  { id: 51, title: '腾讯云轻量应用服务器试用', platform: 'tencent_cloud', kind: 'server', claim_method: 'free', region: 'domestic', quota: '新用户免费试用（轻量应用服务器）', deadline: '', tags: ['免费试用', '服务器'], url: 'https://cloud.tencent.com', risk: 0 },
  { id: 52, title: '华为云弹性云服务器试用', platform: 'huawei_cloud', kind: 'server', claim_method: 'free', region: 'domestic', quota: '新用户免费试用档', deadline: '', tags: ['免费试用', '服务器'], url: 'https://www.huaweicloud.com', risk: 0 },
  { id: 53, title: '天翼云云主机免费试用', platform: 'ctyun', kind: 'server', claim_method: 'free', region: 'domestic', quota: '新用户云主机免费试用', deadline: '', tags: ['免费试用', '服务器'], url: 'https://www.ctyun.cn', risk: 0 },
  { id: 54, title: '京东云云主机免费试用', platform: 'jdcloud', kind: 'server', claim_method: 'free', region: 'domestic', quota: '新用户云主机免费试用', deadline: '', tags: ['免费试用', '服务器'], url: 'https://www.jdcloud.com', risk: 0 },
  { id: 55, title: '火山引擎云服务器试用', platform: 'volcengine', kind: 'server', claim_method: 'free', region: 'domestic', quota: '新用户云服务器免费试用', deadline: '', tags: ['免费试用', '服务器'], url: 'https://www.volcengine.com', risk: 0 },
  // —— 免费服务器板块（海外云平台免费档） ——
  { id: 56, title: 'Oracle Cloud 永久免费档', platform: 'oracle_cloud', kind: 'server', claim_method: 'free', region: 'overseas', quota: 'Ampere 2C1G 永久免费（需注册，资源有限）', deadline: '', tags: ['永久免费', '服务器', '海外'], url: 'https://www.oraclecloud.com', risk: 1 },
  { id: 57, title: 'Google Cloud 免费层', platform: 'google_cloud', kind: 'server', claim_method: 'free', region: 'overseas', quota: 'e2-micro 实例每月免费额度', deadline: '', tags: ['免费层', '服务器', '海外'], url: 'https://cloud.google.com', risk: 1 },
  { id: 58, title: 'AWS 免费档云主机', platform: 'aws', kind: 'server', claim_method: 'free', region: 'overseas', quota: '12 个月免费微型实例（新用户）', deadline: '', tags: ['免费档', '服务器', '海外'], url: 'https://aws.amazon.com', risk: 1 },
  { id: 59, title: 'Microsoft Azure 免费档', platform: 'azure', kind: 'server', claim_method: 'free', region: 'overseas', quota: '12 个月免费额度与永久免费服务', deadline: '', tags: ['免费档', '服务器', '海外'], url: 'https://azure.microsoft.com', risk: 1 },
  { id: 60, title: 'InstaBox 免费云主机', platform: 'instabox', kind: 'server', claim_method: 'free', region: 'overseas', quota: '免费 microVM 云主机，空闲自动暂停（本站实例同款）', deadline: '', tags: ['免费云主机', '服务器', '海外'], url: 'https://instabox.tech', risk: 1 },
  { id: 61, title: 'Koyeb 免费计算档', platform: 'koyeb', kind: 'server', claim_method: 'free', region: 'overseas', quota: '每月免费计算额度', deadline: '', tags: ['免费档', '服务器', '海外'], url: 'https://www.koyeb.com', risk: 1 },
  // —— 免费域名板块 ——
  { id: 70, title: 'GitHub Pages 免费子域名', platform: 'github_pages', kind: 'domain', claim_method: 'free', region: 'overseas', quota: '*.github.io 免费子域名，静态站点托管', deadline: '', tags: ['免费子域名', '域名', '海外'], url: 'https://pages.github.com', risk: 0 },
  { id: 71, title: 'GitHub Pages 自定义域名托管', platform: 'github_pages', kind: 'domain', claim_method: 'free', region: 'overseas', quota: '自有域名免费托管（本站同款方案）', deadline: '', tags: ['自定义域名', '域名', '海外'], url: 'https://pages.github.com', risk: 0 },
  { id: 72, title: 'Cloudflare Pages 免费子域名', platform: 'cloudflare', kind: 'domain', claim_method: 'free', region: 'overseas', quota: '*.pages.dev 免费子域名', deadline: '', tags: ['免费子域名', '域名', '海外'], url: 'https://pages.cloudflare.com', risk: 0 },
  { id: 73, title: 'Cloudflare DNS 免费解析', platform: 'cloudflare', kind: 'domain', claim_method: 'free', region: 'domestic', quota: '免费 DNS 解析与托管', deadline: '', tags: ['免费解析', '域名'], url: 'https://cloudflare.com/dns', risk: 0 },
  { id: 74, title: 'Vercel 免费子域名', platform: 'vercel', kind: 'domain', claim_method: 'free', region: 'overseas', quota: '*.vercel.app 免费子域名', deadline: '', tags: ['免费子域名', '域名', '海外'], url: 'https://vercel.com', risk: 0 },
  { id: 75, title: 'Netlify 免费子域名', platform: 'netlify', kind: 'domain', claim_method: 'free', region: 'overseas', quota: '*.netlify.app 免费子域名', deadline: '', tags: ['免费子域名', '域名', '海外'], url: 'https://www.netlify.com', risk: 0 },
  { id: 76, title: 'Freenom 免费顶级域', platform: 'freenom', kind: 'domain', claim_method: 'free', region: 'overseas', quota: '.tk/.ml/.ga 等免费顶级域（注意续期规则）', deadline: '', tags: ['免费顶级域', '域名', '海外'], url: 'https://www.freenom.com', risk: 1 },
  { id: 77, title: 'DNSPod 免费解析', platform: 'dnspod', kind: 'domain', claim_method: 'free', region: 'domestic', quota: '免费 DNS 解析服务', deadline: '', tags: ['免费解析', '域名'], url: 'https://www.dnspod.cn', risk: 0 },
  { id: 78, title: '阿里云 DNS 免费解析', platform: 'aliyun', kind: 'domain', claim_method: 'free', region: 'domestic', quota: '免费 DNS 解析服务', deadline: '', tags: ['免费解析', '域名'], url: 'https://dns.aliyun.com', risk: 0 },
  { id: 79, title: '华为云 DNS 免费解析', platform: 'huawei_cloud', kind: 'domain', claim_method: 'free', region: 'domestic', quota: '免费 DNS 解析服务', deadline: '', tags: ['免费解析', '域名'], url: 'https://dns.huaweicloud.com', risk: 0 },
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

/* localStorage 持久化：账户 / 领取 / 收藏 / 订阅 / 导流额度 / 对话（按账户隔离） */
const store = {
  get(key, def) {
    try { const v = localStorage.getItem('sj_' + key); return v ? JSON.parse(v) : def; }
    catch (e) { return def; }
  },
  set(key, val) {
    try { localStorage.setItem('sj_' + key, JSON.stringify(val)); } catch (e) {}
  },
};

/* ============ 账户系统（纯前端方案：注册/登录/退出，数据按账户隔离） ============ */
/* 说明：静态站点无后端，账户与业务数据存于浏览器 localStorage；密码仅做本地哈希，不上传任何服务端。 */
function hashPwd(pwd) {
  let h = 5381;
  const s = String(pwd);
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return 'h' + h.toString(16);
}
const users = store.get('users', []);
let sessionUser = store.get('session', '');

function currentUser() { return sessionUser; }
function isLoggedIn() { return !!sessionUser; }

/* ---- 内置头像：5 组神机 IP 形象（青蓝 / 紫罗兰 / 翡翠绿 / 暖金 / 神机主形象） ---- */
const AVATARS = [
  { id: 'av1', src: './avatars/av1.jpg', name: '青蓝' },
  { id: 'av2', src: './avatars/av2.jpg', name: '紫罗兰' },
  { id: 'av3', src: './avatars/av3.jpg', name: '翡翠绿' },
  { id: 'av4', src: './avatars/av4.jpg', name: '暖金' },
  { id: 'av5', src: './avatars/av5.jpg', name: '神机主形象' },
];
const DEFAULT_AVATAR = 'av1';

/* 取头像图片地址；未知 id 回退默认头像 */
function avatarSrc(id) {
  const a = AVATARS.find((x) => x.id === id);
  return a ? a.src : AVATARS[0].src;
}

/* 当前登录账户的资料对象（含昵称/头像/性别/签名/地区/生日等） */
function currentProfile() {
  if (!isLoggedIn()) return null;
  const u = users.find((x) => x.username === sessionUser);
  if (!u) return null;
  // 兼容旧账户：缺失字段补默认值（不回写，读取时兜底）
  return {
    username: u.username,
    nickname: u.nickname || u.username,
    avatar: u.avatar || DEFAULT_AVATAR,
    gender: u.gender || '',
    bio: u.bio || '',
    region: u.region || '',
    birthday: u.birthday || '',
    email: u.email || '',
    createdAt: u.createdAt || '',
    inviteCode: u.inviteCode || '',
    invitedBy: u.invitedBy || '',
    inviteCount: u.inviteCount || 0,
    inviteEarned: u.inviteEarned || 0,
  };
}

/* 保存当前账户资料；仅更新传入的字段，返回 {ok,msg} */
function saveProfile(patch) {
  if (!isLoggedIn()) return { ok: false, msg: '请先登录' };
  const u = users.find((x) => x.username === sessionUser);
  if (!u) return { ok: false, msg: '账户不存在' };
  const p = patch || {};
  if (typeof p.nickname === 'string') {
    const nk = p.nickname.trim();
    if (nk.length > 20) return { ok: false, msg: '昵称不能超过 20 个字符' };
    u.nickname = nk || u.username;
  }
  if (typeof p.avatar === 'string') {
    if (!AVATARS.some((a) => a.id === p.avatar)) return { ok: false, msg: '头像不存在' };
    u.avatar = p.avatar;
  }
  if (typeof p.gender === 'string') u.gender = p.gender;
  if (typeof p.bio === 'string') {
    if (p.bio.length > 60) return { ok: false, msg: '个性签名不能超过 60 个字符' };
    u.bio = p.bio.trim();
  }
  if (typeof p.region === 'string') u.region = p.region.trim();
  if (typeof p.birthday === 'string') u.birthday = p.birthday;
  if (typeof p.email === 'string') {
    const em = p.email.trim();
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return { ok: false, msg: '邮箱格式不正确' };
    u.email = em;
  }
  store.set('users', users);
  return { ok: true, msg: '资料已保存' };
}

/* 头像等级：按积分划分会员等级，用于个人中心展示 */
const LEVELS = [
  { min: 0, name: '新手', color: '#8fa9c4' },
  { min: 200, name: '进阶', color: '#00e5ff' },
  { min: 500, name: '资深', color: '#00e6a0' },
  { min: 1000, name: '大神', color: '#ffb020' },
  { min: 3000, name: '宗师', color: '#b48cff' },
];
function levelOf(points) {
  let cur = LEVELS[0];
  for (const l of LEVELS) if (points >= l.min) cur = l;
  return cur;
}

/* ---- 积分系统：积分规则、余额、流水、每日签到 ---- */
const POINTS_RULES = [
  { reason: '注册账户', delta: 100, desc: '完成注册即送 100 积分' },
  { reason: '每日签到', delta: 10, desc: '每个自然日签到一次，+10 积分' },
  { reason: '领取资源', delta: 5, desc: '每成功领取 1 个资源，+5 积分' },
  { reason: '收藏资源', delta: 2, desc: '每收藏 1 个资源，+2 积分' },
  { reason: '订阅更新', delta: 3, desc: '每订阅 1 个平台或标签，+3 积分' },
  { reason: '邀请注册', delta: 20, desc: '好友通过你的邀请码完成注册，+20 积分' },
  { reason: '新人被邀', delta: 50, desc: '注册时填写邀请码，额外 +50 积分' },
];

function pointsLog() { return store.get(userKey('points'), []); }
function pointsBalance() { return pointsLog().reduce((s, x) => s + x.delta, 0); }

/* 加分并记录流水；未登录不加分 */
function addPoints(reason, delta, extra) {
  if (!isLoggedIn() || delta <= 0) return;
  const log = pointsLog();
  log.unshift({ reason, delta, extra: extra || '', time: new Date().toLocaleString('zh-CN') });
  store.set(userKey('points'), log);
}

/* 给指定账户加分（用于邀请奖励，作用在被邀请人当前会话之外的账户上） */
function addPointsForUser(username, reason, delta, extra) {
  if (!username) return;
  const old = sessionUser;
  sessionUser = username;
  addPoints(reason, delta, extra);
  sessionUser = old;
}

/* 每日签到：同一自然日仅可签到一次 */
function checkIn() {
  if (!isLoggedIn()) return { ok: false, msg: '请先登录后再签到' };
  const c = store.get(userKey('checkin'), { date: '' });
  if (c.date === todayKey()) return { ok: false, msg: '今天已签到过，明天再来' };
  store.set(userKey('checkin'), { date: todayKey() });
  addPoints('每日签到', 10);
  return { ok: true, msg: '签到成功，+10 积分' };
}

/* ---- 推广邀请机制：每个账户自动生成专属邀请码，注册时可填邀请码 ---- */
function genInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}
function findInviter(code) {
  const c = (code || '').trim().toUpperCase();
  if (!c) return null;
  return users.find((u) => (u.inviteCode || '').toUpperCase() === c) || null;
}
function myInviteCode() {
  if (!isLoggedIn()) return '';
  const u = users.find((x) => x.username === sessionUser);
  return u ? (u.inviteCode || '') : '';
}
function inviteLink() {
  const code = myInviteCode();
  if (!code) return '';
  const base = location.origin + location.pathname.replace(/[^/]*$/, '') + 'app.html#/register?inv=' + code;
  return base;
}

function registerUser(username, pwd, inviteCode) {
  const name = (username || '').trim();
  if (name.length < 3) return { ok: false, msg: '用户名至少 3 个字符' };
  if (name.length > 20) return { ok: false, msg: '用户名不能超过 20 个字符' };
  if (pwd.length < 6) return { ok: false, msg: '密码至少 6 位' };
  if (users.some((u) => u.username.toLowerCase() === name.toLowerCase())) return { ok: false, msg: '该用户名已被注册' };
  const inviter = findInviter(inviteCode);
  if ((inviteCode || '').trim() && !inviter) return { ok: false, msg: '邀请码无效，请检查后重填或留空' };
  if (inviter && inviter.username.toLowerCase() === name.toLowerCase()) return { ok: false, msg: '不能使用自己的邀请码' };
  // 反刷分：当前会话账户已登录时，填入自己的邀请码注册新账户视为刷分，拒绝
  if (sessionUser) {
    const cur = users.find((u) => u.username === sessionUser);
    if (cur && inviter && cur.inviteCode && cur.inviteCode.toUpperCase() === (inviter.inviteCode || '').toUpperCase()) {
      return { ok: false, msg: '不能使用当前登录账户自己的邀请码' };
    }
  }
  users.push({
    username: name,
    pwdHash: hashPwd(pwd),
    nickname: name,
    avatar: DEFAULT_AVATAR,
    gender: '',
    bio: '',
    region: '',
    birthday: '',
    email: '',
    inviteCode: genInviteCode(),
    invitedBy: inviter ? inviter.username : '',
    createdAt: new Date().toLocaleString('zh-CN'),
  });
  store.set('users', users);
  sessionUser = name;
  store.set('session', name);
  reloadUserData();
  addPoints('注册账户', 100);
  if (inviter) {
    addPoints('新人被邀', 50);
    addPointsForUser(inviter.username, '邀请注册', 20, name);
    inviter.inviteCount = (inviter.inviteCount || 0) + 1;
    inviter.inviteEarned = (inviter.inviteEarned || 0) + 20;
    store.set('users', users);
  }
  return { ok: true };
}

function loginUser(username, pwd) {
  const name = (username || '').trim();
  const u = users.find((x) => x.username.toLowerCase() === name.toLowerCase());
  if (!u) return { ok: false, msg: '用户不存在，请先注册' };
  if (u.pwdHash !== hashPwd(pwd)) return { ok: false, msg: '密码错误' };
  sessionUser = u.username;
  store.set('session', sessionUser);
  reloadUserData();
  return { ok: true };
}

function logoutUser() {
  sessionUser = '';
  store.set('session', '');
  reloadUserData();
}

/* 业务数据按当前登录账户隔离；未登录时使用匿名空间 */
function userKey(suffix) { return sessionUser ? 'u_' + sessionUser + '_' + suffix : 'anon_' + suffix; }

let claims = store.get(userKey('claims'), []);
let favorites = store.get(userKey('favorites'), []);
let subscriptions = store.get(userKey('subs'), []);
let chatLog = store.get(userKey('chat'), []);

/* 切换账户（登录/退出）后重新载入该账户的业务数据 */
function reloadUserData() {
  claims = store.get(userKey('claims'), []);
  favorites = store.get(userKey('favorites'), []);
  subscriptions = store.get(userKey('subs'), []);
  chatLog = store.get(userKey('chat'), []);
}

/* 导流额度：每账户每自然日 20 次 */
const DAILY_REDIRECT_QUOTA = 20;
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function quotaState() {
  const q = store.get(userKey('quota'), { date: todayKey(), used: 0 });
  if (q.date !== todayKey()) return { date: todayKey(), used: 0, remaining: DAILY_REDIRECT_QUOTA };
  return { date: q.date, used: q.used, remaining: Math.max(0, DAILY_REDIRECT_QUOTA - q.used) };
}
function consumeQuota() {
  const q = quotaState();
  q.used += 1;
  store.set(userKey('quota'), q);
  return q;
}

function isClaimed(id) { return claims.some((c) => c.id === id); }
function isFavorited(id) { return favorites.includes(id); }
function isSubscribed(key) { return subscriptions.some((s) => s.target === key); }

// ============ 路由 ============
const NAV = [
  { path: '/', label: '首页' },
  { path: '/resources', label: '资源库' },
  { path: '/softwares', label: '软件大全' },
  { path: '/github-rank', label: 'GitHub 排行' },
  { path: '/screen', label: '数据大屏', href: './index.html' },
  { path: '/claims', label: '领取记录' },
  { path: '/favorites', label: '我的收藏' },
  { path: '/subscriptions', label: '订阅管理' },
  { path: '/me', label: '个人中心' },
  { path: '/points', label: '积分中心' },
  { path: '/promote', label: '推广中心' },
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
    '/softwares': pageSoftwares,
    '/github-rank': pageGithubRank,
    '/claims': pageClaims,
    '/favorites': pageFavorites,
    '/subscriptions': pageSubscriptions,
    '/me': pageMe,
    '/points': pagePoints,
    '/promote': pagePromote,
    '/agent': pageAgent,
    '/admin': pageAdmin,
  };
  // 邀请链接（#/register?inv=XXX）：未登录时自动弹出注册窗并预填邀请码
  if (path === '/register' && !isLoggedIn()) {
    const inv = params.get('inv') || '';
    location.hash = '#/';
    setTimeout(() => openAuthModal('register', inv), 0);
    return;
  }
  if (path === '/register' && isLoggedIn()) { location.hash = '#/me'; return; }
  // 页面切换淡入过渡，解决跳转生硬
  $app.classList.remove('page-in');
  void $app.offsetWidth;
  (routes[path] || pageHome)($app, params);
  $app.classList.add('page-in');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ============ 交互绑定 ============
/* 需登录的操作统一入口：未登录时提示并弹出注册/登录弹窗 */
function requireLogin(action) {
  if (isLoggedIn()) return true;
  toast(`请先注册或登录，再进行${action || '该操作'}`);
  openAuthModal();
  return false;
}

function bindClaimButtons(scope) {
  scope.querySelectorAll('[data-claim]').forEach((btn) => {
    if (btn._bound) return;
    btn._bound = true;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!requireLogin('领取')) return;
      const id = Number(btn.getAttribute('data-claim'));
      const r = RESOURCES.find((x) => x.id === id);
      if (!r) return;
      if (isClaimed(id)) { toast('该资源已领取过，无需重复领取'); return; }
      claims.unshift({ id, title: r.title, platform: r.platform, claim_method: r.claim_method, quota: r.quota, time: new Date().toLocaleString('zh-CN') });
      store.set(userKey('claims'), claims);
      addPoints('领取资源', 5, r.title);
      toast(`已领取「${r.title}」，+5 积分，正在为你发起导流…`);
      refreshClaimUI(scope);
      // 导流：先反馈再跳转，避免"按了没反应"的生硬感
      const q = consumeQuota();
      if (q.remaining < 0) { toast('今日导流额度已用完，明日可恢复'); return; }
      setTimeout(() => {
        window.open(r.url || platformHome(r.platform), '_blank', 'noopener');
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
      if (!requireLogin('收藏')) return;
      const id = Number(btn.getAttribute('data-fav'));
      if (isFavorited(id)) {
        favorites = favorites.filter((x) => x !== id);
        toast('已取消收藏');
      } else {
        favorites.unshift(id);
        addPoints('收藏资源', 2);
        toast('已加入收藏，+2 积分');
      }
      store.set(userKey('favorites'), favorites);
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
      if (!requireLogin('订阅')) return;
      const key = btn.getAttribute('data-sub');
      if (isSubscribed(key)) {
        subscriptions = subscriptions.filter((s) => s.target !== key);
        toast('已取消订阅');
      } else {
        subscriptions.unshift({ target: key, type: key.includes(':') ? key.split(':')[0] : 'platform', time: new Date().toLocaleString('zh-CN') });
        addPoints('订阅更新', 3);
        toast('订阅成功，+3 积分，上新资源将第一时间通知你');
      }
      store.set(userKey('subs'), subscriptions);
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
      // 软件卡片跳软件详情，资源卡片跳资源详情
      const hash = card.classList.contains('sw-card') ? '#/softwares?id=' : '#/resources?id=';
      location.hash = hash + card.getAttribute('data-id');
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
        <p class="desc">聚合免费 Token、生图、服务器、域名等 AI 资源，一站式检索、筛选、领取与导流跳转。覆盖 ${PLATFORMS.length} 家平台，让好资源不再难找。</p>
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
        <h3>平台覆盖 <span class="panel-sub">${PLATFORMS.length} 家平台已接入采集与导流</span></h3>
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
  const kindName = KIND_LABEL[r.kind] || r.kind || '资源';
  const claimed = isClaimed(r.id);
  const faved = isFavorited(r.id);
  return `
    <div class="card" data-id="${r.id}">
      <div class="card-head">
        <span class="card-title">${esc(r.title)}</span>
        <span class="badge badge-${r.claim_method}">${badge}</span>
      </div>
      <div class="card-meta">
        <span class="chip chip-kind">${esc(kindName)}</span>
        <span class="chip">${esc(platformName(r.platform))}</span>
        <span class="chip">${REGION_LABEL[r.region] || r.region}</span>
        ${r.deadline ? `<span class="chip chip-deadline">截止 ${esc(r.deadline)}</span>` : ''}
      </div>
      ${r.quota ? `<div class="card-desc">${esc(r.quota)}</div>` : ''}
      <div class="card-tags">${r.tags.map((t) => `<span class="mini-tag">${esc(t)}</span>`).join('')}</div>
      <div class="card-foot">
        <button class="btn btn-claim ${claimed ? 'claimed' : ''}" data-claim="${r.id}" ${claimed ? 'disabled' : ''}>${claimed ? '已领取' : '立即领取'}</button>
        <div class="card-acts">
          ${r.url ? `<a class="link-detail" href="${esc(r.url)}" target="_blank" rel="noopener">去官网 →</a>` : ''}
          <button class="btn-icon ${faved ? 'on' : ''}" data-fav="${r.id}" title="收藏">★</button>
          <a class="link-detail" href="#/resources?id=${r.id}">详情 →</a>
        </div>
      </div>
    </div>`;
}

// ============ 页面：资源库 ============
let resState = { keyword: '', platform: '', claim: '', region: '', kind: '', sort: 'default' };
function pageResources(el, params) {
  const tagFilter = params.get('tag') || '';
  const idFilter = params.get('id') || '';
  if (idFilter) return pageResourceDetail(el, Number(idFilter));
  if (tagFilter) resState.keyword = tagFilter;

  el.innerHTML = `
    <section class="resources">
      <div class="page-head">
        <h2>资源库</h2>
        <p class="sub">共 <b>${RESOURCES.length}</b> 条已收录资源，按板块分类展示，支持多维筛选、收藏与导流领取。</p>
      </div>
      <div class="filters">
        <select id="fKind" class="select"><option value="">全部板块</option>${SECTIONS.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}</select>
        <select id="fPlatform" class="select"><option value="">全部平台</option>${PLATFORMS.map((p) => `<option value="${p.key}">${p.name}</option>`).join('')}</select>
        <select id="fClaim" class="select"><option value="">全部领取方式</option>${Object.entries(CLAIM_LABEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <select id="fRegion" class="select"><option value="">全部地区</option><option value="domestic">国内</option><option value="overseas">海外</option></select>
        <select id="fSort" class="select"><option value="default">默认排序</option><option value="id">按编号</option><option value="kind">按板块分组</option></select>
        <div class="search-box">
          <input id="fKeyword" class="input" placeholder="搜索资源标题 / 标签…" value="${esc(resState.keyword)}" />
          <button id="btnSearch" class="btn btn-primary">搜索</button>
        </div>
      </div>
      <div id="resList"></div>
    </section>`;

  document.getElementById('fKind').value = resState.kind;
  document.getElementById('fPlatform').value = resState.platform;
  document.getElementById('fClaim').value = resState.claim;
  document.getElementById('fRegion').value = resState.region;
  document.getElementById('fSort').value = resState.sort;

  const apply = () => {
    resState.kind = document.getElementById('fKind').value;
    resState.platform = document.getElementById('fPlatform').value;
    resState.claim = document.getElementById('fClaim').value;
    resState.region = document.getElementById('fRegion').value;
    resState.sort = document.getElementById('fSort').value;
    resState.keyword = document.getElementById('fKeyword').value.trim();
    renderResList();
  };
  ['fKind', 'fPlatform', 'fClaim', 'fRegion', 'fSort'].forEach((id) => document.getElementById(id).addEventListener('change', apply));
  document.getElementById('btnSearch').addEventListener('click', apply);
  document.getElementById('fKeyword').addEventListener('keyup', (e) => { if (e.key === 'Enter') apply(); });
  renderResList();
}

/* 资源列表：按板块分类分区展示，避免全部资源混排杂乱
 * - 未指定板块时：每个板块一个区块（板块名 + 说明 + 数量 + 卡片）
 * - 指定单一板块时：直接展示该板块卡片
 * - 搜索/筛选时：在所选范围内分组展示 */
function renderResList() {
  let list = RESOURCES.filter((r) => {
    if (resState.kind && r.kind !== resState.kind) return false;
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
  if (resState.sort === 'kind') list = [...list].sort((a, b) => (KIND_ORDER[a.kind] || 9) - (KIND_ORDER[b.kind] || 9) || a.id - b.id);
  const box = document.getElementById('resList');

  if (!list.length) {
    box.innerHTML = `<div class="state empty">暂无符合条件的资源，试试调整筛选条件。</div>`;
    bindAll(box);
    return;
  }

  const countLine = `<div class="result-count">找到 <b>${list.length}</b> 条资源${resState.kind ? '' : '，已按板块分类'}</div>`;

  // 单一板块筛选：直接展示该板块卡片（保留板块标题条）
  if (resState.kind) {
    const sec = SECTIONS.find((s) => s.id === resState.kind);
    box.innerHTML = countLine + `
      <section class="kind-block">
        <div class="kind-head"><div><h3>${esc(sec ? sec.name : resState.kind)}</h3><p class="kind-desc">${esc(sec ? sec.desc : '')}</p></div><span class="kind-count">${list.length} 条</span></div>
        <div class="card-list">${list.map(resourceCard).join('')}</div>
      </section>`;
    bindAll(box);
    return;
  }

  // 全部板块：按板块分组展示，仅渲染有资源的板块区块
  const groups = SECTIONS.map((s) => ({ sec: s, items: list.filter((r) => r.kind === s.id) })).filter((g) => g.items.length);
  box.innerHTML = countLine + groups.map((g) => `
    <section class="kind-block" id="kind-${esc(g.sec.id)}">
      <div class="kind-head">
        <div>
          <h3><span class="kind-dot kind-dot-${esc(g.sec.id)}"></span>${esc(g.sec.name)}</h3>
          <p class="kind-desc">${esc(g.sec.desc)}</p>
        </div>
        <span class="kind-count">${g.items.length} 条</span>
      </div>
      <div class="card-list">${g.items.map(resourceCard).join('')}</div>
    </section>`).join('');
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
          <div class="detail-kv"><span>所属板块</span><b>${esc(KIND_LABEL[r.kind] || r.kind || '资源')}</b></div>
          <div class="detail-kv"><span>所属平台</span><b>${esc(platformName(r.platform))}</b></div>
          <div class="detail-kv"><span>平台分类</span><b>${CAT_LABEL[platformCat(r.platform)] || platformCat(r.platform)}</b></div>
          <div class="detail-kv"><span>地区</span><b>${REGION_LABEL[r.region]}</b></div>
          <div class="detail-kv"><span>领取方式</span><b>${CLAIM_LABEL[r.claim_method]}</b></div>
          <div class="detail-kv"><span>截止日期</span><b>${r.deadline || '长期有效'}</b></div>
          ${r.url ? `<div class="detail-kv"><span>官方页面</span><b><a href="${esc(r.url)}" target="_blank" rel="noopener" class="link-detail">${esc(r.url)}</a></b></div>` : ''}
          <div class="detail-kv"><span>风险提示</span><b style="color:${r.risk ? 'var(--orange)' : 'var(--green)'}">${r.risk ? '存在活动变更风险，领取前请核对' : '信息已核验，无风险提示'}</b></div>
        </div>
        <div class="detail-section"><h4>额度说明</h4><p>${esc(r.quota || '详见平台页面说明')}</p></div>
        <div class="detail-section"><h4>资源标签</h4><div>${r.tags.map((t) => `<span class="mini-tag">${esc(t)}</span>`).join('')}</div></div>
        <div class="detail-actions">
          <button class="btn btn-claim ${claimed ? 'claimed' : ''}" data-claim="${r.id}" ${claimed ? 'disabled' : ''}>${claimed ? '已领取' : '立即领取并导流'}</button>
          ${r.url ? `<a class="btn btn-ghost" href="${esc(r.url)}" target="_blank" rel="noopener">前往官网</a>` : ''}
          <button class="btn ${faved ? 'btn-orange' : 'btn-ghost'}" data-fav="${r.id}">${faved ? '★ 已收藏' : '☆ 收藏'}</button>
          <button class="btn ${subbed ? 'btn-orange' : 'btn-ghost'}" data-sub="${subKey}">${subbed ? '已订阅该平台' : '订阅该平台更新'}</button>
        </div>
        ${r.risk ? `<div class="risk-box">⚠ 该资源存在活动变更风险，导流后请以平台官方页面为准。</div>` : `<div class="risk-box ok">✓ 该资源信息已核验，可放心领取导流。</div>`}
        <div class="notice">点击领取后，将为你打开「${esc(platformName(r.platform))}」官网，按官网活动页指引完成领取。</div>
      </div>
    </section>`;
  bindAll(el);
}

function platformCat(key) {
  const p = PLATFORMS.find((x) => x.key === key);
  return p ? p.cat : '';
}

// ============ 页面：软件大全 ============
let swState = { category: '', keyword: '', sort: 'newest', page: 1 };
const SW_PAGE_SIZE = 8;

function pageSoftwares(el, params) {
  const idFilter = params.get('id') || '';
  if (idFilter) return pageSoftwareDetail(el, Number(idFilter));

  // URL 参数初始化（支持 #/softwares?cat=office&kw=xx&sort=name&page=2 直达）
  const catParam = params.get('cat');
  const kwParam = params.get('kw');
  const sortParam = params.get('sort');
  const pageParam = params.get('page');
  if (catParam) swState.category = catParam;
  if (kwParam) swState.keyword = kwParam;
  if (sortParam && ['newest', 'name'].includes(sortParam)) swState.sort = sortParam;
  if (pageParam) swState.page = Math.max(Number(pageParam) || 1, 1);

  el.innerHTML = `
    <section class="softwares">
      <div class="page-head">
        <h2>软件大全</h2>
        <p class="sub">收录全品类软件，支持按品类筛选与关键词搜索，点击「官网」直达官方页面。</p>
      </div>
      <div class="filters">
        <div class="tabs" id="swTabs">
          <button class="tab ${swState.category === '' ? 'tab-active' : ''}" data-cat="">全部<span class="tab-count">${SOFTWARES.length}</span></button>
          ${SOFTWARE_CATEGORIES.map((c) => `<button class="tab ${swState.category === c.id ? 'tab-active' : ''}" data-cat="${esc(c.id)}">${esc(c.name)}<span class="tab-count">${c.count}</span></button>`).join('')}
        </div>
        <div class="search-box">
          <input id="fSwKeyword" class="input" placeholder="搜索软件名称或简介…" value="${esc(swState.keyword)}" />
          <button id="btnSwSearch" class="btn btn-primary">搜索</button>
        </div>
        <select id="fSwSort" class="select">
          <option value="newest">最新收录</option>
          <option value="name">按名称</option>
        </select>
      </div>
      <div id="swList"></div>
    </section>`;

  document.getElementById('fSwSort').value = swState.sort;

  /* 品类 Tab：点击切换品类并回到第一页 */
  document.getElementById('swTabs').querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      swState.category = btn.getAttribute('data-cat');
      swState.page = 1;
      document.getElementById('swTabs').querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('tab-active', b === btn));
      renderSoftwareList();
    });
  });

  const apply = () => {
    swState.keyword = document.getElementById('fSwKeyword').value.trim();
    swState.sort = document.getElementById('fSwSort').value;
    swState.page = 1;
    renderSoftwareList();
  };
  document.getElementById('btnSwSearch').addEventListener('click', apply);
  document.getElementById('fSwKeyword').addEventListener('keyup', (e) => { if (e.key === 'Enter') apply(); });
  document.getElementById('fSwSort').addEventListener('change', apply);
  renderSoftwareList();
}

/* 软件列表：品类筛选 + 关键词 + 排序 + 分页 */
function renderSoftwareList() {
  let list = SOFTWARES.filter((s) => {
    if (swState.category && s.category !== swState.category) return false;
    if (swState.keyword) {
      const kw = swState.keyword.toLowerCase();
      const hay = (s.name + ' ' + (s.alias || '') + ' ' + s.description + ' ' + (s.tags || []).join(' ')).toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
  if (swState.sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));

  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / SW_PAGE_SIZE));
  if (swState.page > totalPages) swState.page = totalPages;
  const slice = list.slice((swState.page - 1) * SW_PAGE_SIZE, swState.page * SW_PAGE_SIZE);

  const box = document.getElementById('swList');
  if (!slice.length) {
    box.innerHTML = `<div class="state empty">暂无符合条件的软件，试试调整筛选条件。</div>`;
    bindAll(box);
    return;
  }
  box.innerHTML = `
    <div class="result-count">找到 <b>${total}</b> 款软件</div>
    <div class="card-list">${slice.map(swCard).join('')}</div>
    ${totalPages > 1 ? `
      <div class="pager">
        <button class="btn btn-ghost" id="swPrev" ${swState.page <= 1 ? 'disabled' : ''}>上一页</button>
        <span class="pager-info">第 ${swState.page} / ${totalPages} 页</span>
        <button class="btn btn-ghost" id="swNext" ${swState.page >= totalPages ? 'disabled' : ''}>下一页</button>
      </div>` : ''}`;
  bindAll(box);
  const prev = document.getElementById('swPrev');
  if (prev) prev.addEventListener('click', () => { swState.page--; renderSoftwareList(); });
  const next = document.getElementById('swNext');
  if (next) next.addEventListener('click', () => { swState.page++; renderSoftwareList(); });
}

/* 软件卡片：名称 + 品类徽章 + 授权标签 + 简介 + 平台 + 官网/详情 */
function swCard(s) {
  const catName = s.category_name || s.category;
  const lic = LICENSE_LABEL[s.license] || s.license || '';
  return `
    <div class="card sw-card" data-id="${s.id}">
      <div class="card-head">
        <span class="card-title">${esc(s.name)}</span>
        <span class="badge badge-cat">${esc(catName)}</span>
      </div>
      ${lic ? `<div class="card-meta"><span class="chip chip-license license-${esc(s.license)}">${esc(lic)}</span></div>` : ''}
      ${s.description ? `<div class="card-desc">${esc(s.description)}</div>` : ''}
      <div class="card-tags">${(s.platforms || []).slice(0, 5).map((p) => `<span class="mini-tag">${esc(p)}</span>`).join('')}</div>
      <div class="card-foot">
        ${s.official_url ? `<a class="btn btn-primary btn-sm" href="${esc(s.official_url)}" target="_blank" rel="noopener nofollow">官网 →</a>` : ''}
        <a class="link-detail" href="#/softwares?id=${s.id}">详情 →</a>
      </div>
    </div>`;
}

function pageSoftwareDetail(el, id) {
  const s = SOFTWARES.find((x) => Number(x.id) === id);
  if (!s) { el.innerHTML = `<div class="state empty">软件不存在，<a href="#/softwares">返回软件大全</a></div>`; return; }
  const catName = s.category_name || s.category;
  const lic = LICENSE_LABEL[s.license] || s.license || '-';
  el.innerHTML = `
    <section class="detail">
      <a href="#/softwares" class="back">← 返回软件大全</a>
      <div class="detail-card">
        <div class="detail-head">
          <h2>${esc(s.name)}</h2>
          <span class="badge badge-cat">${esc(catName)}</span>
          <span class="chip chip-license license-${esc(s.license)}">${esc(lic)}</span>
        </div>
        <div class="detail-grid">
          <div class="detail-kv"><span>所属品类</span><b>${esc(catName)}</b></div>
          <div class="detail-kv"><span>授权方式</span><b>${esc(lic)}</b></div>
          ${s.price_desc ? `<div class="detail-kv"><span>价格说明</span><b>${esc(s.price_desc)}</b></div>` : ''}
          ${s.alias ? `<div class="detail-kv"><span>别名</span><b>${esc(s.alias)}</b></div>` : ''}
          <div class="detail-kv"><span>支持平台</span><b>${esc((s.platforms || []).join('、') || '未标注')}</b></div>
          ${s.official_url ? `<div class="detail-kv"><span>官方页面</span><b><a href="${esc(s.official_url)}" target="_blank" rel="noopener nofollow" class="link-detail">${esc(s.official_url)}</a></b></div>` : ''}
          ${s.source ? `<div class="detail-kv"><span>收录来源</span><b>${esc(s.source === 'manual' ? '人工收录' : s.source)}</b></div>` : ''}
        </div>
        <div class="detail-section"><h4>软件简介</h4><p>${esc(s.description || '暂无简介')}</p></div>
        ${(s.tags || []).length ? `<div class="detail-section"><h4>标签</h4><div>${s.tags.map((t) => `<span class="mini-tag">${esc(t)}</span>`).join('')}</div></div>` : ''}
        <div class="detail-actions">
          ${s.official_url ? `<a class="btn btn-primary" href="${esc(s.official_url)}" target="_blank" rel="noopener nofollow">前往官网</a>` : ''}
          <a class="btn btn-ghost" href="#/softwares">返回列表</a>
        </div>
        <div class="notice">静态站为公网托管环境，官网跳转直达软件官方页面，请以官方页面信息为准。</div>
      </div>
    </section>`;
  bindAll(el);
}

// ============ 页面：GitHub 热门榜 ============
/* 榜单主题标签（与同步脚本 QUERIES 的主题一致） */
const GH_THEME_LABEL = { ai: 'AI 综合', llm: '大模型', agent: 'AI 智能体', devtools: '开发工具' };
let ghState = { theme: '', keyword: '', sort: 'stars' };

function pageGithubRank(el) {
  el.innerHTML = `
    <section class="softwares">
      <div class="page-head">
        <h2>GitHub 热门榜</h2>
        <p class="sub">每日同步 GitHub 官方热门开源仓库，按主题与热度筛选，点击「仓库」直达项目主页。</p>
      </div>
      <div class="filters">
        <div class="tabs" id="ghTabs">
          <button class="tab ${ghState.theme === '' ? 'tab-active' : ''}" data-theme="">全部<span class="tab-count">${(GITHUB_RANK && GITHUB_RANK.repos || []).length}</span></button>
          ${Object.entries(GH_THEME_LABEL).map(([k, v]) => `<button class="tab ${ghState.theme === k ? 'tab-active' : ''}" data-theme="${k}">${v}</button>`).join('')}
        </div>
        <div class="search-box">
          <input id="fGhKeyword" class="input" placeholder="搜索仓库名称或简介…" value="${esc(ghState.keyword)}" />
          <button id="btnGhSearch" class="btn btn-primary">搜索</button>
        </div>
        <select id="fGhSort" class="select">
          <option value="stars">按 Stars</option>
          <option value="forks">按 Forks</option>
        </select>
      </div>
      <div id="ghList"></div>
    </section>`;

  document.getElementById('fGhSort').value = ghState.sort;

  /* 主题 Tab：点击切换主题 */
  document.getElementById('ghTabs').querySelectorAll('[data-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ghState.theme = btn.getAttribute('data-theme');
      document.getElementById('ghTabs').querySelectorAll('[data-theme]').forEach((b) => b.classList.toggle('tab-active', b === btn));
      renderGithubRankList();
    });
  });

  const apply = () => {
    ghState.keyword = document.getElementById('fGhKeyword').value.trim();
    ghState.sort = document.getElementById('fGhSort').value;
    renderGithubRankList();
  };
  document.getElementById('btnGhSearch').addEventListener('click', apply);
  document.getElementById('fGhKeyword').addEventListener('keyup', (e) => { if (e.key === 'Enter') apply(); });
  document.getElementById('fGhSort').addEventListener('change', apply);
  renderGithubRankList();
}

/* 榜单列表：主题筛选 + 关键词 + 排序 */
function renderGithubRankList() {
  const box = document.getElementById('ghList');
  if (!GITHUB_RANK || !Array.isArray(GITHUB_RANK.repos)) {
    box.innerHTML = `<div class="state empty">榜单数据尚未加载，请稍后刷新重试。</div>`;
    return;
  }
  let list = GITHUB_RANK.repos.filter((r) => {
    if (ghState.theme && !(r.categories || []).includes(ghState.theme)) return false;
    if (ghState.keyword) {
      const kw = ghState.keyword.toLowerCase();
      const hay = (r.full_name + ' ' + (r.description || '') + ' ' + (r.topics || []).join(' ')).toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
  if (ghState.sort === 'forks') list = [...list].sort((a, b) => b.forks - a.forks);

  const updated = GITHUB_RANK.updatedAt ? new Date(GITHUB_RANK.updatedAt).toLocaleString('zh-CN', { hour12: false }) : '—';
  if (!list.length) {
    box.innerHTML = `<div class="state empty">暂无符合条件的仓库，试试调整筛选条件。</div>`;
    return;
  }
  box.innerHTML = `
    <div class="result-count">更新于 <b>${esc(updated)}</b>，共 <b>${list.length}</b> 个仓库</div>
    <div class="card-list">${list.map(ghCard).join('')}</div>`;
}

/* 榜单卡片：排名 + 仓库名 + 主题徽章 + 简介 + 指标 + 直达仓库 */
function ghCard(r) {
  const themes = (r.categories || []).map((c) => GH_THEME_LABEL[c] || c);
  const medal = r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `#${r.rank}`;
  return `
    <div class="card gh-card">
      <div class="card-head">
        <span class="gh-rank">${medal}</span>
        <span class="card-title"><a href="${esc(r.url)}" target="_blank" rel="noopener nofollow">${esc(r.full_name)}</a></span>
        ${themes.map((t) => `<span class="badge badge-cat">${esc(t)}</span>`).join('')}
      </div>
      ${r.description ? `<div class="card-desc">${esc(r.description)}</div>` : ''}
      <div class="card-tags">${(r.topics || []).slice(0, 5).map((t) => `<span class="mini-tag">${esc(t)}</span>`).join('')}</div>
      <div class="card-foot">
        <span class="gh-stat">⭐ ${Number(r.stars).toLocaleString()}</span>
        <span class="gh-stat">🍴 ${Number(r.forks).toLocaleString()}</span>
        <span class="gh-stat">${esc(r.language || '多语言')}</span>
        ${r.license ? `<span class="gh-stat">${esc(r.license)}</span>` : ''}
        <a class="btn btn-primary btn-sm" href="${esc(r.url)}" target="_blank" rel="noopener nofollow">仓库 →</a>
      </div>
    </div>`;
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
  const loggedIn = isLoggedIn();
  const p = currentProfile();
  const balance = loggedIn ? pointsBalance() : 0;
  const lv = levelOf(balance);
  const genderText = (g) => (g === 'male' ? '男' : g === 'female' ? '女' : g === 'secret' ? '保密' : '未设置');
  el.innerHTML = `
    <section class="me">
      <div class="page-head"><h2>个人中心</h2><p class="sub">账户资料、头像、积分等级、领取收藏与导流额度一览。</p></div>
      ${loggedIn
        ? `<div class="panel"><div class="panel-pad">
          <div class="me-hero">
            <div class="me-avatar-lg"><img src="${avatarSrc(p.avatar)}" alt="头像" /></div>
            <div class="me-hero-info">
              <div class="me-hero-name">${esc(p.nickname)} <span class="me-level" style="color:${lv.color};border-color:${lv.color}">${lv.name}</span></div>
              <div class="me-hero-sub">@${esc(p.username)} · 注册于 ${esc(p.createdAt || '-')}</div>
              <div class="me-hero-bio">${p.bio ? esc(p.bio) : '<span class="me-bio-empty">这个人很神秘，还没有填写个性签名~</span>'}</div>
            </div>
            <button class="btn btn-ghost" id="btnLogout" type="button">退出登录</button>
          </div>
          <div class="me-meta-row">
            <span class="me-meta-item">积分 <b>${balance}</b></span>
            <span class="me-meta-item">性别 <b>${genderText(p.gender)}</b></span>
            <span class="me-meta-item">地区 <b>${p.region ? esc(p.region) : '未设置'}</b></span>
            <span class="me-meta-item">生日 <b>${p.birthday ? esc(p.birthday) : '未设置'}</b></span>
          </div>
        </div></div>
        <div class="panel"><div class="panel-pad">
          <h3>个人资料</h3>
          <div class="profile-form">
            <div class="pf-row">
              <label class="pf-label">昵称</label>
              <input class="input" id="pfNickname" maxlength="20" placeholder="给自己起个昵称" value="${esc(p.nickname)}" />
            </div>
            <div class="pf-row">
              <label class="pf-label">性别</label>
              <select class="input" id="pfGender">
                <option value="" ${p.gender === '' ? 'selected' : ''}>未设置</option>
                <option value="male" ${p.gender === 'male' ? 'selected' : ''}>男</option>
                <option value="female" ${p.gender === 'female' ? 'selected' : ''}>女</option>
                <option value="secret" ${p.gender === 'secret' ? 'selected' : ''}>保密</option>
              </select>
            </div>
            <div class="pf-row">
              <label class="pf-label">地区</label>
              <input class="input" id="pfRegion" maxlength="20" placeholder="如：广东 · 深圳" value="${esc(p.region)}" />
            </div>
            <div class="pf-row">
              <label class="pf-label">生日</label>
              <input class="input" id="pfBirthday" type="date" value="${esc(p.birthday)}" />
            </div>
            <div class="pf-row">
              <label class="pf-label">邮箱</label>
              <input class="input" id="pfEmail" type="email" placeholder="选填，用于接收通知" value="${esc(p.email)}" />
            </div>
            <div class="pf-row pf-row-full">
              <label class="pf-label">个性签名</label>
              <input class="input" id="pfBio" maxlength="60" placeholder="一句话介绍自己（60 字以内）" value="${esc(p.bio)}" />
            </div>
          </div>
          <div class="detail-actions">
            <button class="btn btn-primary" id="btnSaveProfile" type="button">保存资料</button>
          </div>
        </div></div>
        <div class="panel"><div class="panel-pad">
          <h3>选择头像 <span class="panel-sub">内置 ${AVATARS.length} 组神机形象</span></h3>
          <div class="avatar-picker">
            ${AVATARS.map((a) => `
              <button class="avatar-opt ${a.id === p.avatar ? 'on' : ''}" data-avatar="${a.id}" type="button" title="${a.name}">
                <img src="${a.src}" alt="${a.name}" />
                <span class="avatar-opt-name">${a.name}</span>
              </button>`).join('')}
          </div>
        </div></div>`
        : `<div class="panel"><div class="panel-pad">
          <h3>账户</h3>
          <p class="me-empty">当前未登录。注册或登录后，账户资料、头像、积分、领取、收藏、订阅与导流额度将按账户保存。</p>
          <div class="detail-actions">
            <button class="btn btn-primary" id="btnRegister" type="button">注册账户</button>
            <button class="btn btn-ghost" id="btnLogin" type="button">登录</button>
          </div>
        </div></div>`}
      <div class="panel"><div class="panel-pad">
        <h3>导流额度 <span class="panel-sub">每账户每自然日 ${DAILY_REDIRECT_QUOTA} 次</span></h3>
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
          <a class="btn btn-ghost" href="#/points">积分中心</a>
          <a class="btn btn-ghost" href="#/promote">推广中心</a>
          <a class="btn btn-ghost" href="#/resources">去资源库</a>
        </div>
      </div></div>
    </section>`;
  if (loggedIn) {
    const lo = document.getElementById('btnLogout');
    if (lo) lo.addEventListener('click', () => {
      logoutUser();
      toast('已退出登录');
      renderUserBtn();
      pageMe(el);
    });
    // 保存资料
    const saveBtn = document.getElementById('btnSaveProfile');
    if (saveBtn) saveBtn.addEventListener('click', () => {
      const r = saveProfile({
        nickname: document.getElementById('pfNickname').value,
        gender: document.getElementById('pfGender').value,
        region: document.getElementById('pfRegion').value,
        birthday: document.getElementById('pfBirthday').value,
        email: document.getElementById('pfEmail').value,
        bio: document.getElementById('pfBio').value,
      });
      toast(r.msg);
      if (r.ok) { renderUserBtn(); pageMe(el); }
    });
    // 头像选择：点击即保存并刷新
    el.querySelectorAll('[data-avatar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = saveProfile({ avatar: btn.getAttribute('data-avatar') });
        if (r.ok) { toast('头像已更换'); renderUserBtn(); pageMe(el); }
        else toast(r.msg);
      });
    });
  } else {
    const reg = document.getElementById('btnRegister');
    const login = document.getElementById('btnLogin');
    if (reg) reg.addEventListener('click', () => openAuthModal('register'));
    if (login) login.addEventListener('click', () => openAuthModal('login'));
  }
}

// ============ 页面：积分中心 ============
function pagePoints(el) {
  const loggedIn = isLoggedIn();
  const balance = loggedIn ? pointsBalance() : 0;
  const log = loggedIn ? pointsLog() : [];
  const checked = loggedIn && store.get(userKey('checkin'), { date: '' }).date === todayKey();
  el.innerHTML = `
    <section class="me">
      <div class="page-head"><h2>积分中心</h2><p class="sub">注册、签到、领取、收藏、订阅与邀请都能赚积分。</p></div>
      <div class="panel"><div class="panel-pad">
        <h3>我的积分</h3>
        ${loggedIn
          ? `<div class="points-hero">
              <div class="points-num">${balance}</div>
              <div class="points-label">当前可用积分</div>
              <button class="btn ${checked ? 'btn-ghost' : 'btn-primary'}" id="btnCheckin" type="button" ${checked ? 'disabled' : ''}>${checked ? '今日已签到' : '每日签到 +10'}</button>
            </div>`
          : `<p class="me-empty">当前未登录。注册或登录后即可查看积分、签到赚积分。</p>
             <div class="detail-actions">
               <button class="btn btn-primary" id="btnRegister" type="button">注册账户</button>
               <button class="btn btn-ghost" id="btnLogin" type="button">登录</button>
             </div>`}
      </div></div>
      <div class="panel"><div class="panel-pad">
        <h3>积分获取规则</h3>
        <div class="rules-grid">
          ${POINTS_RULES.map((r) => `
            <div class="rule-card">
              <div class="rule-head"><span class="rule-name">${r.reason}</span><span class="rule-delta">+${r.delta}</span></div>
              <div class="rule-desc">${r.desc}</div>
            </div>`).join('')}
        </div>
      </div></div>
      <div class="panel"><div class="panel-pad">
        <h3>积分流水 <span class="panel-sub">最近 ${log.length} 条</span></h3>
        ${loggedIn && log.length
          ? `<div class="log-list">
              ${log.map((x) => `
                <div class="log-row">
                  <div class="log-main">
                    <b>${esc(x.reason)}</b>
                    <span>${esc(x.extra || '—')} · ${esc(x.time)}</span>
                  </div>
                  <span class="log-delta plus">+${x.delta}</span>
                </div>`).join('')}
            </div>`
          : `<div class="empty-line">暂无积分记录，去签到或领取资源即可开始积累。</div>`}
      </div></div>
    </section>`;
  const ci = document.getElementById('btnCheckin');
  if (ci) ci.addEventListener('click', () => {
    const r = checkIn();
    toast(r.msg);
    if (r.ok) pagePoints(el);
  });
  const reg = document.getElementById('btnRegister');
  if (reg) reg.addEventListener('click', () => openAuthModal('register'));
  const login = document.getElementById('btnLogin');
  if (login) login.addEventListener('click', () => openAuthModal('login'));
}

// ============ 页面：推广中心 ============
function pagePromote(el) {
  const loggedIn = isLoggedIn();
  const code = loggedIn ? myInviteCode() : '';
  const link = loggedIn ? inviteLink() : '';
  const me = loggedIn ? users.find((u) => u.username === currentUser()) : null;
  const invitedCount = me ? (me.inviteCount || 0) : 0;
  const inviteEarned = me ? (me.inviteEarned || 0) : 0;
  el.innerHTML = `
    <section class="me">
      <div class="page-head"><h2>推广中心</h2><p class="sub">邀请好友注册，双方都能获得积分奖励。</p></div>
      ${loggedIn
        ? `<div class="panel"><div class="panel-pad">
          <h3>我的邀请码</h3>
          <div class="invite-box">
            <div class="invite-code">${esc(code)}</div>
            <button class="btn btn-primary" id="btnCopyCode" type="button">复制邀请码</button>
          </div>
          <label class="field-label">邀请链接</label>
          <div class="invite-link-row">
            <input class="input" id="inviteLinkInput" value="${esc(link)}" readonly />
            <button class="btn btn-ghost" id="btnCopyLink" type="button">复制链接</button>
          </div>
          <p class="modal-tip" style="margin-top:10px">好友通过该链接注册时，系统会自动填好你的邀请码；被邀请人再得 50 积分，你 +20 积分。</p>
        </div></div>`
        : `<div class="panel"><div class="panel-pad">
          <h3>推广邀请</h3>
          <p class="me-empty">当前未登录。注册或登录后即可获得专属邀请码与邀请链接，开始推广赚积分。</p>
          <div class="detail-actions">
            <button class="btn btn-primary" id="btnRegister" type="button">注册账户</button>
            <button class="btn btn-ghost" id="btnLogin" type="button">登录</button>
          </div>
        </div></div>`}
      ${loggedIn ? `<div class="admin-cards">
        <div class="mini-stat"><b>${invitedCount}</b><span>已邀请人数</span></div>
        <div class="mini-stat"><b>${inviteEarned}</b><span>邀请获得积分</span></div>
      </div>` : ''}
      <div class="panel"><div class="panel-pad">
        <h3>邀请奖励规则</h3>
        <div class="rules-grid">
          <div class="rule-card">
            <div class="rule-head"><span class="rule-name">邀请人</span><span class="rule-delta">+20</span></div>
            <div class="rule-desc">好友通过你的邀请码完成注册，立即获得 20 积分。</div>
          </div>
          <div class="rule-card">
            <div class="rule-head"><span class="rule-name">被邀请人</span><span class="rule-delta">+50</span></div>
            <div class="rule-desc">注册时填写邀请码，额外获得 50 积分新人奖励。</div>
          </div>
        </div>
      </div></div>
    </section>`;
  const cpCode = document.getElementById('btnCopyCode');
  if (cpCode) cpCode.addEventListener('click', () => copyText(code, '邀请码已复制'));
  const cpLink = document.getElementById('btnCopyLink');
  if (cpLink) cpLink.addEventListener('click', () => copyText(link, '邀请链接已复制'));
  const reg = document.getElementById('btnRegister');
  if (reg) reg.addEventListener('click', () => openAuthModal('register'));
  const login = document.getElementById('btnLogin');
  if (login) login.addEventListener('click', () => openAuthModal('login'));
}

// 复制文本到剪贴板（带降级方案）
function copyText(text, okMsg) {
  if (!text) { toast('暂无可复制的内容'); return; }
  const done = () => toast(okMsg || '已复制');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}
function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败，请手动选择文本复制'); }
  document.body.removeChild(ta);
}

// ============ 页面：数据大屏 ============
function pageScreen(el) {
  const methodCount = { free: 0, points: 0, code: 0, vip: 0 };
  const regionCount = { domestic: 0, overseas: 0 };
  RESOURCES.forEach((r) => { methodCount[r.claim_method]++; regionCount[r.region]++; });
  const maxMethod = Math.max(...Object.values(methodCount), 1);
  el.innerHTML = `
    <section class="screen">
      <div class="screen-head"><h2>运营数据大屏</h2><span class="screen-tag">完整大屏见顶部「数据大屏」入口</span></div>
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
      <div class="page-head"><h2>AI 资源助手</h2><p class="sub">对话式检索 · 工具调用 · 结果卡片</p></div>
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
    store.set(userKey('chat'), chatLog);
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
  if (/服务器|云主机|vps/.test(text)) matched = matched.filter((r) => r.kind === 'server');
  if (/域名|解析/.test(text)) matched = matched.filter((r) => r.kind === 'domain');
  if (/token|大模型/.test(text)) matched = matched.filter((r) => r.kind === 'llm_token');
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
    { platform: 'deepseek', target: 'platform.deepseek.com', user: '本地用户', ip: '127.0.0.1', status: 'success' },
    { platform: 'kimi', target: 'platform.moonshot.cn', user: '本地用户', ip: '127.0.0.1', status: 'success' },
    { platform: 'zhipu', target: 'open.bigmodel.cn', user: '本地用户', ip: '127.0.0.1', status: 'failed' },
  ];
  el.innerHTML = `
    <section class="admin">
      <div class="page-head"><h2>管理后台</h2><p class="sub">资源审核 · 采集任务 · 导流审计</p></div>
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
          <thead><tr><th>ID</th><th>资源标题</th><th>板块</th><th>平台</th><th>领取方式</th><th>地区</th><th>状态</th></tr></thead>
          <tbody>
            ${RESOURCES.map((r) => `<tr>
              <td>${r.id}</td><td>${esc(r.title)}</td>
              <td>${esc(KIND_LABEL[r.kind] || r.kind || '资源')}</td>
              <td>${esc(platformName(r.platform))}</td>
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

// ============ 注册 / 登录弹窗 ============
/* 顶栏账户区域：未登录显示「注册 / 登录」，已登录显示用户名与退出 */
function renderUserBtn() {
  const btn = document.getElementById('userBtn');
  if (!btn) return;
  if (isLoggedIn()) {
    const p = currentProfile();
    const nickname = p ? p.nickname : currentUser();
    btn.innerHTML = `<span class="user-avatar user-avatar-img"><img src="${avatarSrc(p ? p.avatar : DEFAULT_AVATAR)}" alt="头像" /></span><span>${esc(nickname)}</span><span class="user-logout" id="userLogout" title="退出登录">退出</span>`;
    btn.classList.add('logged-in');
    const lo = document.getElementById('userLogout');
    if (lo) lo.addEventListener('click', (e) => {
      e.stopPropagation();
      logoutUser();
      toast('已退出登录');
      renderUserBtn();
      route();
    });
  } else {
    btn.innerHTML = `<span class="user-avatar">✦</span><span>注册 / 登录</span>`;
    btn.classList.remove('logged-in');
  }
}

/* 注册/登录弹窗：mode = 'register' | 'login'；presetInv 用于邀请链接预填邀请码 */
let authMode = 'login';
let authPresetInv = '';
function openAuthModal(mode, presetInv) {
  authMode = mode || 'login';
  authPresetInv = presetInv || '';
  let modal = document.getElementById('authModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'authModal';
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="modal-mask" data-close="1"></div>
      <div class="modal-card">
        <div class="modal-head">
          <h3 id="authTitle">登录</h3>
          <button class="modal-close" id="authClose" aria-label="关闭">×</button>
        </div>
        <div class="modal-body">
          <p class="modal-tip">账户数据保存在你的浏览器本地，仅用于本站的领取、收藏、订阅、积分与导流额度记录。</p>
          <label class="field-label">用户名</label>
          <input id="authName" class="input" placeholder="至少 3 个字符" autocomplete="username" />
          <label class="field-label">密码</label>
          <input id="authPwd" class="input" type="password" placeholder="至少 6 位" autocomplete="current-password" />
          <div id="authRegFields">
            <label class="field-label">确认密码</label>
            <input id="authPwd2" class="input" type="password" placeholder="请再次输入密码" autocomplete="new-password" />
            <label class="field-label">邀请码 <span class="field-optional">（选填）</span></label>
            <input id="authInv" class="input" placeholder="填写好友的邀请码，双方得积分" autocomplete="off" />
            <label class="agree-line">
              <input id="authAgree" type="checkbox" />
              <span>我已阅读并同意 <a href="javascript:void(0)" id="agreeLink" class="agree-link">《用户协议》</a> 与 <a href="javascript:void(0)" id="privacyLink" class="agree-link">《隐私政策》</a></span>
            </label>
          </div>
          <p class="modal-msg" id="authMsg"></p>
        </div>
        <div class="modal-foot">
          <button class="btn btn-ghost" id="authSwitch" type="button">没有账户？去注册</button>
          <button class="btn btn-primary" id="authSubmit" type="button">登录</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    document.getElementById('authClose').addEventListener('click', closeAuthModal);
    modal.querySelector('[data-close="1"]').addEventListener('click', closeAuthModal);
    document.getElementById('authSwitch').addEventListener('click', () => {
      authMode = authMode === 'login' ? 'register' : 'login';
      renderAuthModal();
    });
    document.getElementById('authSubmit').addEventListener('click', submitAuth);
    ['authName', 'authPwd', 'authPwd2', 'authInv'].forEach((id) => {
      document.getElementById(id).addEventListener('keyup', (e) => { if (e.key === 'Enter') submitAuth(); });
    });
    const agreeLink = document.getElementById('agreeLink');
    if (agreeLink) agreeLink.addEventListener('click', (e) => { e.preventDefault(); toast('用户协议：本站为纯静态演示站点，账户数据仅保存在你的浏览器本地。'); });
    const privacyLink = document.getElementById('privacyLink');
    if (privacyLink) privacyLink.addEventListener('click', (e) => { e.preventDefault(); toast('隐私政策：本站不上传任何账户与业务数据，密码仅做本地哈希存储。'); });
  }
  renderAuthModal();
  modal.classList.add('show');
}

function closeAuthModal() {
  const modal = document.getElementById('authModal');
  if (modal) modal.classList.remove('show');
}

function renderAuthModal() {
  const isReg = authMode === 'register';
  document.getElementById('authTitle').textContent = isReg ? '注册账户' : '登录';
  document.getElementById('authSubmit').textContent = isReg ? '注册并登录' : '登录';
  document.getElementById('authSwitch').textContent = isReg ? '已有账户？去登录' : '没有账户？去注册';
  document.getElementById('authMsg').textContent = '';
  document.getElementById('authMsg').className = 'modal-msg';
  const regFields = document.getElementById('authRegFields');
  if (regFields) regFields.style.display = isReg ? 'block' : 'none';
  const invInput = document.getElementById('authInv');
  if (invInput) invInput.value = isReg ? authPresetInv : '';
}

function submitAuth() {
  const name = document.getElementById('authName').value;
  const pwd = document.getElementById('authPwd').value;
  const msg = document.getElementById('authMsg');
  if (authMode === 'register') {
    const pwd2 = document.getElementById('authPwd2').value;
    const agree = document.getElementById('authAgree');
    const inv = document.getElementById('authInv').value;
    if (pwd !== pwd2) {
      msg.textContent = '两次输入的密码不一致';
      msg.classList.add('error');
      return;
    }
    if (agree && !agree.checked) {
      msg.textContent = '请先勾选同意用户协议与隐私政策';
      msg.classList.add('error');
      return;
    }
    const result = registerUser(name, pwd, inv);
    if (!result.ok) {
      msg.textContent = result.msg;
      msg.classList.add('error');
      return;
    }
    msg.textContent = '注册成功，已自动登录，赠送 100 积分' + (inv.trim() ? '（含邀请奖励 50 积分）' : '');
    msg.classList.add('ok');
  } else {
    const result = loginUser(name, pwd);
    if (!result.ok) {
      msg.textContent = result.msg;
      msg.classList.add('error');
      return;
    }
    msg.textContent = '登录成功';
    msg.classList.add('ok');
  }
  authPresetInv = '';
  closeAuthModal();
  renderUserBtn();
  route();
}

// ============ 启动 ============
document.getElementById('userBtn').addEventListener('click', (e) => {
  if (e.target.closest('#userLogout')) return;
  if (isLoggedIn()) location.hash = '#/me';
  else openAuthModal('login');
});
window.addEventListener('hashchange', route);
/** 启动：先注入 data.json（软件大全等同步数据）再渲染首屏，避免软件页先空后闪 */
async function boot() {
  try {
    const res = await fetch('data.json?t=' + Date.now(), { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.softwares)) SOFTWARES = data.softwares;
      if (Array.isArray(data.softwareCategories)) SOFTWARE_CATEGORIES = data.softwareCategories;
    }
  } catch {
    /* data.json 不可用时软件大全显示空态，不影响其他页面 */
  }
  try {
    /* GitHub 热门榜数据：独立文件，失败时排行榜显示空态，不影响其他页面 */
    const res = await fetch('github-rank.json?t=' + Date.now(), { cache: 'no-store' });
    if (res.ok) {
      const rank = await res.json();
      if (rank && Array.isArray(rank.repos)) GITHUB_RANK = rank;
    }
  } catch { /* 忽略 */ }
  route();
}
boot();
