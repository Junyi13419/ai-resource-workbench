import type { PlatformCollectConfig } from './types.js';

/**
 * 一期 15 家真实平台种子（W3 真实平台适配器接入，拍板 A 平台清单）
 * 清单来源：《项目交付方案》A. 业务与范围 第 1 条（已裁决）——
 * LLM Token 8 家、生图 3 家、语音 2 家、3D/综合 2 家。
 *
 * 说明：
 * - listUrl 指向平台公开的免费额度/活动聚合页（基线配置，联调期按实际页面校准选择器）；
 * - 选择器缺省时 L2/L3 退化为同源链接提取，保证零配置也能跑通骨架；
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

const NEXT_PAGINATION = { mode: 'next', nextSelector: 'a.next, li.next a, .pagination a:last-child', maxPages: 3 } as const;

export const PLATFORM_SEEDS: PlatformSeed[] = [
  // ---------- LLM Token（8 家） ----------
  {
    code: 'deepseek',
    displayName: 'DeepSeek',
    kind: 'llm_token',
    baseUrl: 'https://platform.deepseek.com',
    collect: { listUrl: 'https://api-docs.deepseek.com/zh-cn/quick_start/quota', pagination: NEXT_PAGINATION },
  },
  {
    code: 'kimi',
    displayName: '月之暗面 Kimi',
    kind: 'llm_token',
    baseUrl: 'https://platform.moonshot.cn',
    collect: { listUrl: 'https://platform.moonshot.cn/docs/guide/start-using-kimi-cli', pagination: NEXT_PAGINATION },
  },
  {
    code: 'zhipu',
    displayName: '智谱清言',
    kind: 'llm_token',
    baseUrl: 'https://open.bigmodel.cn',
    collect: { listUrl: 'https://open.bigmodel.cn/dev/api/normal-model/glm-4', pagination: NEXT_PAGINATION },
  },
  {
    code: 'baidu_wenxin',
    displayName: '百度文心',
    kind: 'llm_token',
    baseUrl: 'https://cloud.baidu.com',
    collect: { listUrl: 'https://cloud.baidu.com/doc/WENXINWORKSHOP/s/Fm2vrveyu', pagination: NEXT_PAGINATION },
  },
  {
    code: 'aliyun_qianfan',
    displayName: '阿里云通义',
    kind: 'llm_token',
    baseUrl: 'https://bailian.console.aliyun.com',
    collect: { listUrl: 'https://help.aliyun.com/zh/model-studio/overview', pagination: NEXT_PAGINATION },
  },
  {
    code: 'minimax',
    displayName: 'MiniMax',
    kind: 'llm_token',
    baseUrl: 'https://platform.minimaxi.com',
    collect: { listUrl: 'https://platform.minimaxi.com/docs/guides/text-generation', pagination: NEXT_PAGINATION },
  },
  {
    code: 'baichuan',
    displayName: '百川',
    kind: 'llm_token',
    baseUrl: 'https://platform.baichuan-ai.com',
    collect: { listUrl: 'https://platform.baichuan-ai.com/docs', pagination: NEXT_PAGINATION },
  },
  {
    code: 'xiaomi_llm',
    displayName: '小米大模型',
    kind: 'llm_token',
    baseUrl: 'https://api.xiaomi.com',
    collect: { listUrl: 'https://api.xiaomi.com/docs', pagination: NEXT_PAGINATION },
  },

  // ---------- 生图（3 家） ----------
  {
    code: 'siliconflow',
    displayName: 'SiliconFlow',
    kind: 'image',
    baseUrl: 'https://siliconflow.cn',
    collect: { listUrl: 'https://siliconflow.cn/models', pagination: NEXT_PAGINATION },
  },
  {
    code: 'gitee_ai',
    displayName: 'Gitee AI',
    kind: 'image',
    baseUrl: 'https://ai.gitee.com',
    collect: { listUrl: 'https://ai.gitee.com/models', pagination: NEXT_PAGINATION },
  },
  {
    code: 'liblibai',
    displayName: 'LiblibAI',
    kind: 'image',
    baseUrl: 'https://www.liblibai.com',
    collect: { listUrl: 'https://www.liblibai.com/activity', pagination: NEXT_PAGINATION },
  },

  // ---------- 语音（2 家） ----------
  {
    code: 'volcengine_voice',
    displayName: '火山引擎',
    kind: 'voice',
    baseUrl: 'https://www.volcengine.com',
    collect: { listUrl: 'https://www.volcengine.com/docs/6561', pagination: NEXT_PAGINATION },
  },
  {
    code: 'minimax_voice',
    displayName: 'MiniMax 语音',
    kind: 'voice',
    baseUrl: 'https://platform.minimaxi.com',
    collect: { listUrl: 'https://platform.minimaxi.com/docs/guides/speech-synthesis', pagination: NEXT_PAGINATION },
  },

  // ---------- 3D/综合（2 家） ----------
  {
    code: 'modelscope',
    displayName: 'ModelScope',
    kind: '3d',
    baseUrl: 'https://www.modelscope.cn',
    collect: { listUrl: 'https://www.modelscope.cn/activities', pagination: NEXT_PAGINATION },
  },
  {
    code: 'nvidia_nim',
    displayName: 'NVIDIA NIM',
    kind: '3d',
    baseUrl: 'https://build.nvidia.com',
    collect: { listUrl: 'https://build.nvidia.com/explore/discover', pagination: NEXT_PAGINATION },
  },
];
