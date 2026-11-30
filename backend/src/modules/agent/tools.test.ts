import { describe, expect, it } from 'vitest';
import { getTool, TOOL_NAMES, type ToolCall } from './tools.js';
import type { ResourceStore, ResourceRow } from '../resources/store.js';

/** FakeStore：内存资源表，验证工具参数校验与查询透传 */
function createFakeStore() {
  const rows: ResourceRow[] = [
    {
      id: '1', platform_id: '1', platform_name: 'deepseek', activity_id: null,
      title: 'DeepSeek 新用户免费额度', activity_title: null, quota_desc: '免费 2000 万 tokens',
      frequency_desc: '一次性', region: 'domestic', claim_method: 'free',
      deadline_at: new Date('2026-12-31T00:00:00Z'), risk_note: '以官方页面为准',
      risk_level: 1, status: 'published', data_status: 'fresh',
      source_url: 'https://example.com/deepseek', tags: ['LLM', '免费额度'],
      first_seen_at: new Date(), last_seen_at: new Date(), created_at: new Date(),
    },
    {
      id: '2', platform_id: '2', platform_name: 'midjourney', activity_id: null,
      title: 'Midjourney 生图体验包', activity_title: null, quota_desc: '免费 50 次生成',
      frequency_desc: '一次性', region: 'overseas', claim_method: 'free',
      deadline_at: null, risk_note: null,
      risk_level: 1, status: 'published', data_status: 'fresh',
      source_url: 'https://example.com/mj', tags: ['生图'],
      first_seen_at: new Date(), last_seen_at: new Date(), created_at: new Date(),
    },
  ];
  const store: ResourceStore = {
    async listResources(q) {
      const items = rows.filter((r) => {
        if (q.status && r.status !== q.status) return false;
        if (q.claimMethod && r.claim_method !== q.claimMethod) return false;
        if (q.region && r.region !== q.region) return false;
        if (q.tag && !r.tags.includes(q.tag)) return false;
        if (q.platform && r.platform_name !== q.platform) return false;
        return true;
      });
      const page = Math.max(q.page, 1);
      const size = Math.min(Math.max(q.pageSize, 1), 50);
      return { items: items.slice((page - 1) * size, page * size), total: items.length, page, pageSize: size };
    },
    async getResource(id) {
      return rows.find((r) => String(r.id) === String(id)) ?? null;
    },
    async searchResources(keyword) {
      const kw = keyword.toLowerCase();
      return rows.filter((r) => r.title.toLowerCase().includes(kw) || (r.quota_desc ?? '').toLowerCase().includes(kw));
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
  return { store, rows };
}

describe('工具白名单（W5 智能体）', () => {
  it('白名单仅四类工具且 getTool 可取', () => {
    expect(TOOL_NAMES).toEqual(['search_resources', 'filter_resources', 'recommend_by_purpose', 'get_claim_guide']);
    for (const name of TOOL_NAMES) {
      expect(getTool(name)).not.toBeNull();
    }
  });

  it('白名单外工具名返回 null', () => {
    expect(getTool('delete_resource')).toBeNull();
    expect(getTool('claim_resource')).toBeNull();
  });

  it('search_resources 正常执行并透传关键词', async () => {
    const { store } = createFakeStore();
    const tool = getTool('search_resources')!;
    tool.validate({ keyword: 'DeepSeek' });
    const items = await tool.execute(store, { keyword: 'DeepSeek' });
    expect(items).toHaveLength(1);
    expect(items[0].title).toContain('DeepSeek');
  });

  it('search_resources 缺 keyword 校验失败', () => {
    const tool = getTool('search_resources')!;
    expect(() => tool.validate({})).toThrow(/keyword 必填/);
    expect(() => tool.validate({ keyword: '  ' })).toThrow(/keyword 必填/);
    expect(() => tool.validate({ keyword: 123 })).toThrow(/必须为字符串/);
  });

  it('filter_resources 按领取方式/地区筛选', async () => {
    const { store } = createFakeStore();
    const tool = getTool('filter_resources')!;
    tool.validate({ claimMethod: 'free' });
    const items = await tool.execute(store, { claimMethod: 'free' });
    expect(items).toHaveLength(2);

    tool.validate({ region: 'overseas' });
    const overseas = await tool.execute(store, { region: 'overseas' });
    expect(overseas).toHaveLength(1);
    expect(overseas[0].region).toBe('overseas');
  });

  it('filter_resources 非法枚举校验失败（拍板 A-1/A-2）', () => {
    const tool = getTool('filter_resources')!;
    expect(() => tool.validate({ claimMethod: 'hack' })).toThrow(/free\/points\/code\/vip/);
    expect(() => tool.validate({ region: 'cn' })).toThrow(/domestic\/overseas/);
  });

  it('recommend_by_purpose 命中规则时按条件筛选', async () => {
    const { store } = createFakeStore();
    const tool = getTool('recommend_by_purpose')!;
    tool.validate({ purpose: '有没有免费的资源' });
    const items = await tool.execute(store, { purpose: '有没有免费的资源' });
    expect(items.every((r) => r.claim_method === 'free')).toBe(true);
  });

  it('recommend_by_purpose 规则无命中时退化为关键词搜索', async () => {
    const { store } = createFakeStore();
    const tool = getTool('recommend_by_purpose')!;
    tool.validate({ purpose: 'DeepSeek' });
    const items = await tool.execute(store, { purpose: 'DeepSeek' });
    expect(items).toHaveLength(1);
  });

  it('get_claim_guide 存在返回单条、不存在返回空', async () => {
    const { store } = createFakeStore();
    const tool = getTool('get_claim_guide')!;
    tool.validate({ resourceId: 1 });
    const found = await tool.execute(store, { resourceId: 1 });
    expect(found).toHaveLength(1);
    expect(found[0].id).toBe('1');

    const missing = await tool.execute(store, { resourceId: 999 });
    expect(missing).toEqual([]);
  });

  it('get_claim_guide 非法 resourceId 校验失败', () => {
    const tool = getTool('get_claim_guide')!;
    expect(() => tool.validate({})).toThrow(/resourceId 必填/);
    expect(() => tool.validate({ resourceId: 1.5 })).toThrow(/必须为整数/);
    expect(() => tool.validate({ resourceId: 0 })).toThrow(/不得小于 1/);
  });

  it('工具调用类型 ToolCall 与白名单一致', () => {
    const calls: ToolCall[] = [
      { name: 'search_resources', args: { keyword: 'x' } },
      { name: 'get_claim_guide', args: { resourceId: 1 } },
    ];
    expect(calls.every((c) => getTool(c.name) !== null)).toBe(true);
  });
});
