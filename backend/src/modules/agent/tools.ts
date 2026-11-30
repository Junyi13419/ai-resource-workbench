import type { ResourceStore, ResourceRow } from '../resources/store.js';

/**
 * 智能体工具层（W5）
 * 白名单四类无写操作工具：search_resources / filter_resources / recommend_by_purpose / get_claim_guide
 * 所有工具仅读资源库，不做任何写操作（拍板 D-2 一期范围）。
 */

/** 一次工具调用 */
export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

/** 工具规格：描述 + 参数校验 + 执行 */
export interface ToolSpec {
  name: string;
  description: string;
  /** 参数校验：非法时抛错（编排层捕获后转为 error 事件） */
  validate(args: Record<string, unknown>): void;
  /** 执行：返回命中的资源行（无命中返回空数组） */
  execute(store: ResourceStore, args: Record<string, unknown>): Promise<ResourceRow[]>;
}

/** 白名单工具名（唯一合法取值） */
export const TOOL_NAMES = [
  'search_resources',
  'filter_resources',
  'recommend_by_purpose',
  'get_claim_guide',
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

const CLAIM_METHOD_VALUES = ['free', 'points', 'code', 'vip'] as const;
const REGION_VALUES = ['domestic', 'overseas'] as const;

function assertString(args: Record<string, unknown>, key: string, opts: { required?: boolean; min?: number; max?: number } = {}): string {
  const v = args[key];
  if (v === undefined || v === null || v === '') {
    if (opts.required) throw new Error(`工具参数 ${key} 必填`);
    return '';
  }
  if (typeof v !== 'string') throw new Error(`工具参数 ${key} 必须为字符串`);
  const trimmed = v.trim();
  if (trimmed === '') {
    if (opts.required) throw new Error(`工具参数 ${key} 必填`);
    return '';
  }
  if (opts.min !== undefined && trimmed.length < opts.min) throw new Error(`工具参数 ${key} 长度不足 ${opts.min}`);
  if (opts.max !== undefined && trimmed.length > opts.max) throw new Error(`工具参数 ${key} 超长（上限 ${opts.max}）`);
  return trimmed;
}

function assertNumber(args: Record<string, unknown>, key: string, opts: { required?: boolean; min?: number; max?: number } = {}): number {
  const v = args[key];
  if (v === undefined || v === null) {
    if (opts.required) throw new Error(`工具参数 ${key} 必填`);
    return NaN;
  }
  const n = Number(v);
  if (!Number.isInteger(n)) throw new Error(`工具参数 ${key} 必须为整数`);
  if (opts.min !== undefined && n < opts.min) throw new Error(`工具参数 ${key} 不得小于 ${opts.min}`);
  if (opts.max !== undefined && n > opts.max) throw new Error(`工具参数 ${key} 不得大于 ${opts.max}`);
  return n;
}

function normalizeLimit(args: Record<string, unknown>): number {
  const raw = args.limit;
  if (raw === undefined || raw === null) return 10;
  return assertNumber(args, 'limit', { min: 1, max: 50 });
}

/** 关键词搜索：标题/摘要匹配 */
function searchResourcesTool(): ToolSpec {
  return {
    name: 'search_resources',
    description: '按关键词搜索已发布资源（标题/额度描述匹配），返回资源列表。',
    validate(args) {
      assertString(args, 'keyword', { required: true, min: 1, max: 100 });
      normalizeLimit(args);
    },
    async execute(store, args) {
      const keyword = assertString(args, 'keyword');
      return store.searchResources(keyword, normalizeLimit(args));
    },
  };
}

/** 多维筛选：平台/领取方式/地区/标签 */
function filterResourcesTool(): ToolSpec {
  return {
    name: 'filter_resources',
    description: '按平台、领取方式、地区、标签筛选已发布资源，返回资源列表。',
    validate(args) {
      assertString(args, 'platform', { max: 64 });
      assertString(args, 'tag', { max: 64 });
      const claimMethod = args.claimMethod;
      if (claimMethod !== undefined && claimMethod !== null && claimMethod !== '') {
        if (typeof claimMethod !== 'string' || !(CLAIM_METHOD_VALUES as readonly string[]).includes(claimMethod)) {
          throw new Error('工具参数 claimMethod 仅支持 free/points/code/vip');
        }
      }
      const region = args.region;
      if (region !== undefined && region !== null && region !== '') {
        if (typeof region !== 'string' || !(REGION_VALUES as readonly string[]).includes(region)) {
          throw new Error('工具参数 region 仅支持 domestic/overseas');
        }
      }
      normalizeLimit(args);
    },
    async execute(store, args) {
      const res = await store.listResources({
        platform: assertString(args, 'platform') || undefined,
        tag: assertString(args, 'tag') || undefined,
        claimMethod: (args.claimMethod as string | undefined) || undefined,
        region: (args.region as string | undefined) || undefined,
        status: 'published',
        sort: 'newest',
        page: 1,
        pageSize: normalizeLimit(args),
      });
      return res.items;
    },
  };
}

/** 用途推荐规则表：用途关键词 → 筛选条件 */
const PURPOSE_RULES: Array<{ match: RegExp; tag?: string; claimMethod?: string; region?: string }> = [
  { match: /免费|白送|不要钱/, claimMethod: 'free' },
  { match: /积分/, claimMethod: 'points' },
  { match: /兑换码|激活码|口令/, claimMethod: 'code' },
  { match: /会员|VIP|vip/, claimMethod: 'vip' },
  { match: /海外|境外|国外/, region: 'overseas' },
  { match: /国内|境内/, region: 'domestic' },
  { match: /生图|画图|绘图|文生图|图像生成/, tag: '生图' },
  { match: /语音|配音|朗读|TTS/, tag: '语音' },
  { match: /3D|建模|三维/, tag: '3D' },
];

/** 按用途推荐：规则命中筛选条件，未命中则退化为关键词搜索 */
function recommendByPurposeTool(): ToolSpec {
  return {
    name: 'recommend_by_purpose',
    description: '根据用户用途（如免费、积分、生图、语音等）推荐已发布资源。',
    validate(args) {
      assertString(args, 'purpose', { required: true, min: 1, max: 100 });
      normalizeLimit(args);
    },
    async execute(store, args) {
      const purpose = assertString(args, 'purpose');
      const matched = PURPOSE_RULES.filter((r) => r.match.test(purpose));
      if (matched.length > 0) {
        const res = await store.listResources({
          tag: matched.find((r) => r.tag)?.tag,
          claimMethod: matched.find((r) => r.claimMethod)?.claimMethod,
          region: matched.find((r) => r.region)?.region,
          status: 'published',
          sort: 'newest',
          page: 1,
          pageSize: normalizeLimit(args),
        });
        if (res.items.length > 0) return res.items;
      }
      // 规则无命中或筛选无结果：退化为关键词搜索
      return store.searchResources(purpose, normalizeLimit(args));
    },
  };
}

/** 领取指引：查询指定资源的领取方式、截止时间、来源与风险提示 */
function getClaimGuideTool(): ToolSpec {
  return {
    name: 'get_claim_guide',
    description: '查询指定资源 id 的领取指引：领取方式、截止时间、来源链接与风险提示。',
    validate(args) {
      assertNumber(args, 'resourceId', { required: true, min: 1, max: 1_000_000_000 });
    },
    async execute(store, args) {
      const id = assertNumber(args, 'resourceId');
      const row = await store.getResource(id);
      return row ? [row] : [];
    },
  };
}

/** 工具注册表（白名单） */
const TOOLS: Record<ToolName, ToolSpec> = {
  search_resources: searchResourcesTool(),
  filter_resources: filterResourcesTool(),
  recommend_by_purpose: recommendByPurposeTool(),
  get_claim_guide: getClaimGuideTool(),
};

/** 按名取工具（白名单外返回 null） */
export function getTool(name: string): ToolSpec | null {
  return Object.prototype.hasOwnProperty.call(TOOLS, name) ? TOOLS[name as ToolName] : null;
}
