import { describe, expect, it } from 'vitest';
import {
  classifyIntent,
  composeReply,
  MAX_TOOL_ROUNDS,
  planTools,
  runAgent,
  toResourceCard,
  type AgentState,
} from './orchestrator.js';
import type { ResourceStore, ResourceRow } from '../resources/store.js';

function makeRow(id: string, overrides: Partial<ResourceRow> = {}): ResourceRow {
  return {
    id,
    platform_id: '1',
    platform_name: 'deepseek',
    activity_id: null,
    title: `资源${id}`,
    activity_title: null,
    quota_desc: '免费额度',
    frequency_desc: '一次性',
    region: 'domestic',
    claim_method: 'free',
    deadline_at: new Date('2026-12-31T00:00:00Z'),
    risk_note: '以官方页面为准',
    risk_level: 1,
    status: 'published',
    data_status: 'fresh',
    source_url: `https://example.com/${id}`,
    tags: ['LLM'],
    first_seen_at: new Date(),
    last_seen_at: new Date(),
    created_at: new Date(),
    ...overrides,
  };
}

function createFakeStore() {
  const store: ResourceStore = {
    async listResources() {
      return { items: [makeRow('1')], total: 1, page: 1, pageSize: 10 };
    },
    async getResource(id) {
      return makeRow(String(id));
    },
    async searchResources(keyword) {
      return keyword.includes('无结果') ? [] : [makeRow('1')];
    },
    async semanticSearch() {
      return [];
    },
    async listTags() {
      return [];
    },
    async listPlatforms() {
      return [];
    },
  };
  return store;
}

describe('意图识别与工具规划（W5 智能体）', () => {
  it('classifyIntent 识别领取/推荐/搜索/兜底', () => {
    expect(classifyIntent('这个资源怎么领取')).toBe('claim');
    expect(classifyIntent('帮我推荐几个生图资源')).toBe('recommend');
    expect(classifyIntent('搜索免费的大模型资源')).toBe('search');
    expect(classifyIntent('你好')).toBe('search');
  });

  it('planTools：领取意图带数字 id → get_claim_guide', () => {
    const calls = planTools('资源 42 怎么领取', 'claim');
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe('get_claim_guide');
    expect(calls[0].args).toEqual({ resourceId: 42 });
  });

  it('planTools：领取意图无 id → 先 search_resources', () => {
    const calls = planTools('DeepSeek 怎么领取', 'claim');
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe('search_resources');
  });

  it('planTools：推荐意图 → recommend_by_purpose', () => {
    const calls = planTools('帮我推荐免费的语音资源', 'recommend');
    expect(calls[0].name).toBe('recommend_by_purpose');
    expect(calls[0].args.purpose).toContain('推荐');
  });

  it('planTools：搜索意图剥离引导词提取关键词', () => {
    const calls = planTools('帮我搜索免费额度', 'search');
    expect(calls[0].name).toBe('search_resources');
    expect(calls[0].args.keyword).toBe('免费额度');
  });
});

describe('runAgent 状态图执行（W5 智能体）', () => {
  it('搜索意图完整执行并组织回复（禁止编造：无结果如实告知）', async () => {
    const state = await runAgent(createFakeStore(), '搜索不存在的资源');
    expect(state.intent).toBe('search');
    expect(state.degraded).toBe(true);
    expect(state.rounds).toBe(1);
    expect(state.toolResults).toHaveLength(1);
    expect(state.toolResults[0].items).toHaveLength(1);
    expect(state.reply).toContain('找到 1 个相关资源');
  });

  it('无结果时回复不编造资源（Prompt 约束，回显关键词）', async () => {
    const state = await runAgent(createFakeStore(), '搜索无结果的关键词');
    expect(state.toolResults[0].items).toEqual([]);
    // 空结果如实告知，并回显用户关键词，不编造资源
    expect(state.reply).toContain('暂时没有找到');
    expect(state.reply).toContain('无结果');
    expect(state.reply).not.toContain('找到 1 个相关资源');
  });

  it('领取意图带 id 走 get_claim_guide', async () => {
    const state = await runAgent(createFakeStore(), '资源 7 怎么领取');
    expect(state.intent).toBe('claim');
    expect(state.toolCalls[0].name).toBe('get_claim_guide');
    expect(state.reply).toContain('资源7');
  });

  it('工具校验失败时记录错误并组织兜底回复', async () => {
    const state = await runAgent(createFakeStore(), '领取 0');
    // get_claim_guide resourceId=0 校验失败
    expect(state.toolResults[0].error).toBeTruthy();
    expect(state.reply.length).toBeGreaterThan(0);
  });

  it('工具轮次不超过 MAX_TOOL_ROUNDS', async () => {
    const state = await runAgent(createFakeStore(), '推荐资源');
    expect(state.rounds).toBeLessThanOrEqual(MAX_TOOL_ROUNDS);
  });

  it('composeReply 风险原样转述（Prompt 约束）', () => {
    const state: AgentState = {
      input: 'x', intent: 'search', degraded: true, rounds: 1,
      toolCalls: [],
      toolResults: [
        {
          call: { name: 'search_resources', args: {} },
          items: [makeRow('1', { risk_note: '额度有限，先到先得，逾期作废' })],
        },
      ],
      reply: '',
    };
    const reply = composeReply(state);
    expect(reply).toContain('额度有限，先到先得，逾期作废');
  });

  it('composeReply 去重多工具结果', () => {
    const state: AgentState = {
      input: 'x', intent: 'search', degraded: true, rounds: 2,
      toolCalls: [],
      toolResults: [
        { call: { name: 'search_resources', args: {} }, items: [makeRow('1'), makeRow('2')] },
        { call: { name: 'recommend_by_purpose', args: {} }, items: [makeRow('2'), makeRow('3')] },
      ],
      reply: '',
    };
    const reply = composeReply(state);
    expect(reply).toContain('找到 3 个相关资源');
  });

  it('toResourceCard 输出对话卡片字段', () => {
    const card = toResourceCard(makeRow('1'));
    expect(card.id).toBe('1');
    expect(card.claim_method).toBe('free');
    expect(card.source_url).toContain('example.com');
    expect(card.tags).toEqual(['LLM']);
  });
});
