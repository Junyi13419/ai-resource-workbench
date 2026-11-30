import type { PlatformCollectConfig } from './types.js';

/**
 * 一期 15 家真实平台种子（W3 真实平台适配器接入，拍板 A 平台清单）
 * 清单来源：《项目交付方案》A. 业务与范围 第 1 条（已裁决）——
 * LLM Token 8 家、生图 3 家、语音 2 家、3D/综合 2 家。
 *
 * W4 选择器校准说明（按 2026-11-30 实际页面 DOM 抓取校准，探测脚本 scripts/probe-platforms.mjs）：
 * - 选择器为基线配置，标注了各平台 DOM 类型与适用采集层（L2 静态可解析 / L3 需渲染）；
 * - L2 可解析平台：item 指向真实列表项容器，字段选择器在项内查找；
 * - 纯 JS 壳平台（modelscope / liblib.art / baichuan / xiaomimimo / moark）：
 *   SSR 无内容，L2 抓不到，selectors 留空退化为同源链接提取，实际由 L3 Playwright 渲染后采集；
 * - 本文件为「注册表链注册」与「DB 种子 SQL」的单一数据源，平台增补只需在此追加。
 */
export interface PlatformSeed {
  /** 平台编码（platform.name，采集链注册键，稳定不随意改） */
  code: string;
  /** 展示名 */
  displayName: string;
  /** 平台类型（platform.kind：llm_token / image / voice / 3d） */
  kind: 'llm_token' | 'image' | 'voice' | '3d';
  /** 平台主站 */
  baseUrl: string;
  /** 采集配置（与 platform.config.collect 同构） */
  collect: PlatformCollectConfig;
}

/** 通用分页（next 模式，取不到下一页则单页终止；对无分页文档站为无害空转） */
const NEXT_PAGINATION = { mode: 'next', nextSelector: 'a.next, li.next a, .pagination a:last-child', maxPages: 3 } as const;

export const PLATFORM_SEEDS: PlatformSeed[] = [
  // ---------- LLM Token（8 家） ----------
  {
    code: 'deepseek',
    displayName: 'DeepSeek',
    kind: 'llm_token',
    baseUrl: 'https://platform.deepseek.com',
    // Docusaurus 文档站，资源为定价/额度文档条目，侧边栏 .theme-doc-sidebar-item
    collect: {
      listUrl: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing',
      selectors: { item: '.theme-doc-sidebar-item a, .menu a' },
      pagination: NEXT_PAGINATION,
    },
  },
  {
    code: 'kimi',
    displayName: '月之暗面 Kimi',
    kind: 'llm_token',
    baseUrl: 'https://platform.moonshot.cn',
    // Mintlify 文档站，侧边栏导航 #navigation-items
    collect: {
      listUrl: 'https://platform.kimi.com/docs/get-api-key',
      selectors: { item: '#navigation-items a, nav a' },
      pagination: NEXT_PAGINATION,
    },
  },
  {
    code: 'zhipu',
    displayName: '智谱清言',
    kind: 'llm_token',
    baseUrl: 'https://open.bigmodel.cn',
    // Mintlify 风格文档站（docs.bigmodel.cn），侧边栏导航
    collect: {
      listUrl: 'https://docs.bigmodel.cn/cn/guide/start/introduction',
      selectors: { item: '#navigation-items a, nav a' },
      pagination: NEXT_PAGINATION,
    },
  },
  {
    code: 'baidu_wenxin',
    displayName: '百度文心',
    kind: 'llm_token',
    baseUrl: 'https://cloud.baidu.com',
    // 云文档门户，导航条目为 ul li > a
    collect: {
      listUrl: 'https://cloud.baidu.com/doc/qianfan/index.html',
      selectors: { item: '#__next ul li a, main ul li a' },
      pagination: NEXT_PAGINATION,
    },
  },
  {
    code: 'aliyun_qianfan',
    displayName: '阿里云通义',
    kind: 'llm_token',
    baseUrl: 'https://bailian.console.aliyun.com',
    // 帮助文档站，侧边栏服务菜单
    collect: {
      listUrl: 'https://help.aliyun.com/zh/model-studio/overview',
      selectors: { item: 'nav a, [class*="menu"] a' },
      pagination: NEXT_PAGINATION,
    },
  },
  {
    code: 'minimax',
    displayName: 'MiniMax',
    kind: 'llm_token',
    baseUrl: 'https://platform.minimaxi.com',
    // Mintlify 文档站，侧边栏导航 #navigation-items
    collect: {
      listUrl: 'https://platform.minimax.cn/docs/guides/text-generation',
      selectors: { item: '#navigation-items a, nav a' },
      pagination: NEXT_PAGINATION,
    },
  },
  {
    code: 'baichuan',
    displayName: '百川',
    kind: 'llm_token',
    baseUrl: 'https://platform.baichuan-ai.com',
    // 纯 JS 壳（SSR 仅页脚），selectors 留空退化为同源链接，实际由 L3 渲染后采集
    collect: {
      listUrl: 'https://platform.baichuan-ai.com/docs',
      pagination: NEXT_PAGINATION,
    },
  },
  {
    code: 'xiaomi_llm',
    displayName: '小米大模型',
    kind: 'llm_token',
    baseUrl: 'https://platform.xiaomimimo.com',
    // Xiaomi MiMo 开放平台，文档页为 JS 壳，selectors 留空，实际由 L3 渲染后采集
    collect: {
      listUrl: 'https://mimo.mi.com/docs',
      pagination: NEXT_PAGINATION,
    },
  },

  // ---------- 生图（3 家） ----------
  {
    code: 'siliconflow',
    displayName: 'SiliconFlow',
    kind: 'image',
    baseUrl: 'https://siliconflow.cn',
    // SSR 模型卡片：a.motion_card 为卡片根（含模型名/描述/发布时间），item 即 a，标题取自身文本
    collect: {
      listUrl: 'https://siliconflow.cn/models',
      selectors: { item: 'a.motion_card' },
      pagination: NEXT_PAGINATION,
    },
  },
  {
    code: 'gitee_ai',
    displayName: 'Gitee AI',
    kind: 'image',
    baseUrl: 'https://ai.gitee.com',
    // 跳转 moark.com/models，模型列表为 JS 渲染，selectors 留空，实际由 L3 渲染后采集
    collect: {
      listUrl: 'https://ai.gitee.com/models',
      pagination: NEXT_PAGINATION,
    },
  },
  {
    code: 'liblibai',
    displayName: 'LiblibAI',
    kind: 'image',
    baseUrl: 'https://www.liblib.art',
    // 原 liblibai.com 域名已失效，改用 www.liblib.art；首页为 JS 壳，selectors 留空，实际由 L3 渲染后采集
    collect: {
      listUrl: 'https://www.liblib.art/',
      pagination: NEXT_PAGINATION,
    },
  },

  // ---------- 语音（2 家） ----------
  {
    code: 'volcengine_voice',
    displayName: '火山引擎',
    kind: 'voice',
    baseUrl: 'https://www.volcengine.com',
    // arco 文档站，菜单项 .arco-menu-item 内含链接
    collect: {
      listUrl: 'https://docs.volcengine.com/docs/doubao-voice?lang=zh',
      selectors: { item: '.arco-menu-item a' },
      pagination: NEXT_PAGINATION,
    },
  },
  {
    code: 'minimax_voice',
    displayName: 'MiniMax 语音',
    kind: 'voice',
    baseUrl: 'https://platform.minimaxi.com',
    // 语音合成 TTS 文档（speech-t2a-http），Mintlify 风格，侧边栏导航
    collect: {
      listUrl: 'https://platform.minimax.cn/docs/api-reference/speech-t2a-http',
      selectors: { item: '#navigation-items a, nav a' },
      pagination: NEXT_PAGINATION,
    },
  },

  // ---------- 3D/综合（2 家） ----------
  {
    code: 'modelscope',
    displayName: 'ModelScope',
    kind: '3d',
    baseUrl: 'https://www.modelscope.cn',
    // 活动页为纯 JS 壳（SSR 仅 4.5KB），selectors 留空，实际由 L3 渲染后采集
    collect: {
      listUrl: 'https://www.modelscope.cn/activities',
      pagination: NEXT_PAGINATION,
    },
  },
  {
    code: 'nvidia_nim',
    displayName: 'NVIDIA NIM',
    kind: '3d',
    baseUrl: 'https://build.nvidia.com',
    // /models 模型组织卡片：main 内以 / 开头的相对链接（NVIDIA/Moonshotai 等组织）
    collect: {
      listUrl: 'https://build.nvidia.com/models',
      selectors: { item: '#main-content a[href^="/"], main a[href^="/"]' },
      pagination: NEXT_PAGINATION,
    },
  },
];
