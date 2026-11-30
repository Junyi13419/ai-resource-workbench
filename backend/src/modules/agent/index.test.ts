import Fastify from 'fastify';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { createAgentPlugin } from './index.js';
import type { ResourceStore, ResourceRow } from '../resources/store.js';
import { createAuthToken } from '../user/token.js';

const SECRET = 'agent-route-secret';
/** 构造合法登录令牌（与路由 loadConfig().redirect.secret 同源） */
function makeToken(): string {
  return createAuthToken(
    { userId: 1, username: 'tester', exp: Math.floor(Date.now() / 1000) + 3600 },
    SECRET,
  );
}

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

function createFakeStore(): ResourceStore {
  return {
    async listResources() {
      return { items: [makeRow('1')], total: 1, page: 1, pageSize: 10 };
    },
    async getResource() {
      return makeRow('1');
    },
    async searchResources() {
      return [makeRow('1')];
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
}

/** 解析 SSE 文本为事件数组 */
function parseSse(raw: string): Array<{ event: string; data: Record<string, unknown> }> {
  const events: Array<{ event: string; data: Record<string, unknown> }> = [];
  for (const block of raw.split('\n\n')) {
    const lines = block.split('\n').filter((l) => l.startsWith('event:') || l.startsWith('data:'));
    const event = lines.find((l) => l.startsWith('event:'))?.slice(6).trim();
    const data = lines.find((l) => l.startsWith('data:'))?.slice(5).trim();
    if (event && data) {
      events.push({ event, data: JSON.parse(data) });
    }
  }
  return events;
}

async function buildApp(store: ResourceStore = createFakeStore()) {
  const app = Fastify();
  await app.register(createAgentPlugin(store));
  await app.ready();
  return app;
}

describe('agent 路由（W5 智能体 SSE）', () => {
  beforeEach(() => {
    process.env.REDIRECT_SECRET = SECRET;
  });
  afterEach(() => {
    delete process.env.REDIRECT_SECRET;
  });

  it('未登录访问 /api/v1/agent/chat 返回 401（W7 安全加固）', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/agent/chat',
      payload: { message: '帮我找免费的资源' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('错误令牌访问 /api/v1/agent/chat 返回 401', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/agent/chat',
      payload: { message: '帮我找免费的资源' },
      headers: { authorization: 'Bearer wrong.token' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('POST /api/v1/agent/chat 返回 SSE 事件序列 meta → delta* → resources → done', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/agent/chat',
      payload: { message: '帮我找免费的资源' },
      headers: { authorization: `Bearer ${makeToken()}` },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    // 降级标记（拍板 D-3：模型不可用 → 工具直查）
    expect(res.headers['x-degrade']).toBe('tool-direct');

    const events = parseSse(res.payload);
    const names = events.map((e) => e.event);
    expect(names[0]).toBe('meta');
    expect(names.at(-1)).toBe('done');
    expect(names).toContain('delta');
    expect(names).toContain('resources');

    const meta = events[0].data;
    expect(meta.degraded).toBe(true);
    expect(meta.degrade).toBe('tool-direct');
    expect(meta.toolCalls).toEqual(['recommend_by_purpose']);

    const done = events.at(-1)!.data;
    expect(done.reply).toContain('找到');
    expect(done.rounds).toBe(1);
  });

  it('领取意图 SSE 携带 resources 卡片', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/agent/chat',
      payload: { message: '资源 1 怎么领取' },
      headers: { authorization: `Bearer ${makeToken()}` },
    });

    const events = parseSse(res.payload);
    const resourcesEvent = events.find((e) => e.event === 'resources');
    expect(resourcesEvent).toBeDefined();
    const items = resourcesEvent!.data.items as Array<Record<string, unknown>>;
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('1');
    expect(items[0].claim_method).toBe('free');
  });

  it('message 缺失或超长返回 400', async () => {
    const app = await buildApp();
    const empty = await app.inject({
      method: 'POST',
      url: '/api/v1/agent/chat',
      payload: {},
      headers: { authorization: `Bearer ${makeToken()}` },
    });
    expect(empty.statusCode).toBe(400);

    const long = await app.inject({
      method: 'POST',
      url: '/api/v1/agent/chat',
      payload: { message: 'x'.repeat(501) },
      headers: { authorization: `Bearer ${makeToken()}` },
    });
    expect(long.statusCode).toBe(400);
  });

  it('GET /api/v1/agent 探活返回 ready', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/v1/agent' });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('ready');
  });
});
