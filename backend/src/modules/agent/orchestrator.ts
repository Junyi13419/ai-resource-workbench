import type { ResourceStore, ResourceRow } from '../resources/store.js';
import { splitSearchSegments } from '../resources/store.js';
import { getTool, type ToolCall } from './tools.js';

/**
 * 智能体编排器（W5）：简化 LangGraph 风格状态图
 * 节点链：意图识别 → 工具规划 → 参数校验 → 工具执行 → 结果组织 → SSE 输出
 * 一期无真实 LLM 依赖：意图识别与工具规划用规则实现（模型不可用时工具直查降级，
 * 响应头 X-Degrade: tool-direct 标记，拍板 D-2/D-3）。
 */

/** 编排状态（状态图节点间流转的共享状态） */
export interface AgentState {
  /** 用户输入 */
  input: string;
  /** 意图：search（搜索）/ recommend（推荐）/ claim（领取指引）/ general（兜底） */
  intent: 'search' | 'recommend' | 'claim' | 'general';
  /** 规划出的工具调用（按轮次展开） */
  toolCalls: ToolCall[];
  /** 工具执行结果（按调用顺序） */
  toolResults: Array<{ call: ToolCall; items: ResourceRow[]; error?: string }>;
  /** 最终组织的文本回复 */
  reply: string;
  /** 是否降级（模型不可用 → 工具直查） */
  degraded: boolean;
  /** 已消耗的工具轮次 */
  rounds: number;
}

export const MAX_TOOL_ROUNDS = 3;

/** 意图识别：关键词规则（一期不依赖模型） */
export function classifyIntent(input: string): AgentState['intent'] {
  const text = input.trim();
  if (/领取|怎么领|如何领|领一下|领取指引|领用/.test(text)) return 'claim';
  if (/推荐|适合|帮我找|有什么|求推荐|怎么选|哪个好/.test(text)) return 'recommend';
  if (text.length >= 2) return 'search';
  return 'general';
}

/**
 * 工具规划（规则版，等价于模型不可用时的工具直查降级路径）
 * - search：抽取关键词 → search_resources
 * - recommend：整句作为用途 → recommend_by_purpose
 * - claim：提取数字 id → get_claim_guide；无 id 则先 search 再取首条的领取指引
 * - general：search_resources 兜底
 */
export function planTools(input: string, intent: AgentState['intent']): ToolCall[] {
  const text = input.trim();
  switch (intent) {
    case 'claim': {
      const idMatch = text.match(/\d{1,9}/);
      if (idMatch) {
        return [{ name: 'get_claim_guide', args: { resourceId: Number(idMatch[0]) } }];
      }
      // 无明确 id：先搜索，再由执行结果组织领取指引
      const kw = text.replace(/领取|怎么领|如何领|领一下|领取指引|领用/g, '').trim();
      return [{ name: 'search_resources', args: { keyword: kw || text, limit: 3 } }];
    }
    case 'recommend':
      return [{ name: 'recommend_by_purpose', args: { purpose: text, limit: 5 } }];
    case 'search':
    default: {
      const kw = text.replace(/^(帮我|请)?(找|搜索|搜一下|查一下|看看|搜|查)/g, '').trim();
      return [{ name: 'search_resources', args: { keyword: kw || text, limit: 5 } }];
    }
  }
}

/** 资源行 → 对话卡片摘要（供 SSE resources 事件） */
export function toResourceCard(row: ResourceRow) {
  return {
    id: String(row.id),
    platform_id: String(row.platform_id),
    platform_name: row.platform_name,
    title: row.title,
    quota_desc: row.quota_desc,
    frequency_desc: row.frequency_desc,
    region: row.region,
    claim_method: row.claim_method,
    deadline_at: row.deadline_at,
    risk_note: row.risk_note,
    risk_level: row.risk_level,
    source_url: row.source_url,
    tags: row.tags,
  };
}

/** 结果组织：把工具结果组织为自然语言回复（Prompt 约束：禁止编造、风险原样转述） */
export function composeReply(state: AgentState): string {
  const items = state.toolResults.flatMap((r) => r.items);
  if (items.length === 0) {
    const err = state.toolResults.find((r) => r.error);
    if (err) return `查询未能完成：${err.error}。请换个说法再试试。`;
    // 空结果回显用户关键词（仅中文片段，避免乱码/资源名回显造成误导）
    const echo = splitSearchSegments(state.input)
      .filter((s) => /[一-鿿]/.test(s))
      .slice(0, 3)
      .join('、');
    if (state.intent === 'claim') {
      return echo
        ? `没有找到与「${echo}」相关的资源的领取指引，请确认资源名称或编号后重试。`
        : '没有找到对应资源的领取指引，请确认资源名称或编号后重试。';
    }
    if (state.intent === 'general') {
      return '我是 AI 资源助手，可以帮你搜索、推荐 AI 资源，或查询资源的领取指引。试试问我「有哪些免费的 AI 资源」。';
    }
    return echo
      ? `暂时没有找到与「${echo}」相关的已发布资源，可以换个关键词或调整筛选条件再试试。`
      : '暂时没有找到符合条件的资源，可以换关键词或调整筛选条件再试试。';
  }

  const lines: string[] = [];
  const deduped = new Set<string>();
  const uniq = items.filter((r) => (deduped.has(String(r.id)) ? false : (deduped.add(String(r.id)), true)));

  lines.push(`找到 ${uniq.length} 个相关资源：`);
  uniq.slice(0, 5).forEach((r, i) => {
    const claimLabel = { free: '免费', points: '积分', code: '兑换码', vip: '会员' }[r.claim_method] ?? r.claim_method;
    const regionLabel = r.region === 'domestic' ? '国内' : r.region === 'overseas' ? '海外' : r.region;
    lines.push(`${i + 1}. ${r.title}（${r.platform_name ?? '未知平台'} · ${regionLabel} · 领取方式：${claimLabel}）`);
    if (r.quota_desc) lines.push(`   额度：${r.quota_desc}`);
    if (r.deadline_at) lines.push(`   截止：${new Date(r.deadline_at).toLocaleDateString('zh-CN')}`);
    if (r.risk_note) lines.push(`   风险提示：${r.risk_note}`);
  });
  lines.push('以上信息来自平台公开页面，领取前请以平台官方说明为准。');
  return lines.join('\n');
}

/**
 * 运行状态图：意图识别 → 工具规划 → 参数校验 → 工具执行 → 结果组织
 * 参数校验失败/工具执行失败时记录错误并继续（单工具失败不中断整体），
 * 工具轮次上限 MAX_TOOL_ROUNDS（一期规划最多 1 轮，保留上限约束）。
 */
export async function runAgent(store: ResourceStore, input: string): Promise<AgentState> {
  const state: AgentState = {
    input,
    intent: 'general',
    toolCalls: [],
    toolResults: [],
    reply: '',
    degraded: true, // 一期无模型接入，恒走工具直查降级
    rounds: 0,
  };

  // 节点 1：意图识别
  state.intent = classifyIntent(input);

  // 节点 2：工具规划
  state.toolCalls = planTools(input, state.intent);

  // 节点 3+4：参数校验 + 工具执行（逐轮，上限 MAX_TOOL_ROUNDS）
  for (const call of state.toolCalls.slice(0, MAX_TOOL_ROUNDS)) {
    if (state.rounds >= MAX_TOOL_ROUNDS) break;
    state.rounds += 1;
    const tool = getTool(call.name);
    if (!tool) {
      state.toolResults.push({ call, items: [], error: `未知工具：${call.name}` });
      continue;
    }
    try {
      tool.validate(call.args);
      const items = await tool.execute(store, call.args);
      state.toolResults.push({ call, items });
    } catch (err) {
      state.toolResults.push({ call, items: [], error: err instanceof Error ? err.message : '工具执行失败' });
    }
  }

  // 节点 5：结果组织
  state.reply = composeReply(state);
  return state;
}
