import { describe, expect, it, vi } from 'vitest';
import type { FastifyBaseLogger } from 'fastify';
import { RetryExhaustedError } from '../../common/retry.js';
import { runCollectTask, type CollectStore } from './collector.js';
import { computeResourceFingerprint } from '../../common/fingerprint.js';
import type { PlatformAdapter, RawResourceItem } from './adapters/types.js';

/** 最小可用的 Fastify 日志桩 */
function fakeLogger(): FastifyBaseLogger {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    fatal: vi.fn(),
    child: vi.fn().mockReturnThis(),
  } as unknown as FastifyBaseLogger;
}

/** 内存版采集数据层（不依赖真实 PG） */
class FakeStore implements CollectStore {
  tasks = new Map<string, { id: string; platform_id: string; task_type: string; status: string; nextRunAt: Date | null }>();
  resources = new Map<string, string>(); // fingerprint -> resource id
  logs: Array<{ status: string; message: string }> = [];
  touched: string[] = [];
  private nextResourceId = 1;

  constructor(taskId = '1', platformId = '10') {
    this.tasks.set(taskId, { id: taskId, platform_id: platformId, task_type: 'full', status: 'idle', nextRunAt: null });
  }

  async claimTask(taskId: string) {
    const t = this.tasks.get(taskId);
    if (!t || t.status === 'running') return null;
    t.status = 'running';
    return { id: t.id, platform_id: t.platform_id, task_type: t.task_type, config: {} };
  }

  async getPlatform() {
    return { name: 'demo_platform', config: {} };
  }

  async findResourceByFingerprint(fingerprint: string) {
    return this.resources.get(fingerprint) ?? null;
  }

  async insertResource(row: { fingerprint: string }) {
    this.resources.set(row.fingerprint, String(this.nextResourceId++));
  }

  async touchResource(resourceId: string) {
    this.touched.push(resourceId);
  }

  async writeLog(row: { status: string; message: string }) {
    this.logs.push({ status: row.status, message: row.message });
  }

  async markTaskFinished(taskId: string, status: 'success' | 'failed', nextRunAt: Date | null) {
    const t = this.tasks.get(taskId);
    if (t) {
      t.status = status;
      t.nextRunAt = nextRunAt;
    }
  }
}

/** 可编程适配器：按队列依次返回结果或抛错 */
function fakeAdapter(behavior: Array<RawResourceItem[] | Error>): PlatformAdapter {
  let i = 0;
  return {
    platformCode: 'demo_platform',
    level: 'L1',
    async collect() {
      const next = behavior[Math.min(i, behavior.length - 1)];
      i++;
      if (next instanceof Error) throw next;
      return next;
    },
  };
}

const fastRetry = { retries: 2, backoffDelaysMs: [1, 2], sleep: () => Promise.resolve() };

const itemA: RawResourceItem = { sourceUrl: 'https://a.com/x', title: '资源A' };
const itemB: RawResourceItem = { sourceUrl: 'https://b.com/y', title: '资源B' };

describe('runCollectTask（W2 采集器）', () => {
  it('新资源全部入库并落成功日志、任务按 T+1 排期', async () => {
    const store = new FakeStore();
    const summary = await runCollectTask('1', fakeLogger(), {
      store,
      adapterOverride: fakeAdapter([[itemA, itemB]]),
      retry: fastRetry,
    });
    expect(summary).toEqual({ fetched: 2, inserted: 2, duplicated: 0 });
    expect(store.resources.size).toBe(2);
    expect(store.logs).toHaveLength(1);
    expect(store.logs[0].status).toBe('success');
    const task = store.tasks.get('1')!;
    expect(task.status).toBe('success');
    expect(task.nextRunAt).toBeInstanceOf(Date); // T+1：24h 后再次运行
  });

  it('指纹命中已有资源时跳过入库并刷新 last_seen', async () => {
    const store = new FakeStore();
    // 预置同指纹资源
    const fp = computeResourceFingerprint('demo_platform', itemA.sourceUrl);
    store.resources.set(fp, '99');
    const summary = await runCollectTask('1', fakeLogger(), {
      store,
      adapterOverride: fakeAdapter([[itemA, itemB]]),
      retry: fastRetry,
    });
    expect(summary).toEqual({ fetched: 2, inserted: 1, duplicated: 1 });
    expect(store.touched).toEqual(['99']);
  });

  it('采集重试耗尽：写失败日志、告警、任务置 failed 且不自动排期（拍板 C-5）', async () => {
    const store = new FakeStore();
    const alert = vi.fn();
    await expect(
      runCollectTask('1', fakeLogger(), {
        store,
        adapterOverride: fakeAdapter([new Error('网络不可达')]),
        retry: fastRetry,
        alert,
      }),
    ).rejects.toBeInstanceOf(RetryExhaustedError);
    expect(store.logs).toHaveLength(1);
    expect(store.logs[0].status).toBe('failed');
    expect(alert).toHaveBeenCalledOnce();
    const task = store.tasks.get('1')!;
    expect(task.status).toBe('failed');
    expect(task.nextRunAt).toBeNull(); // 等待人工补采，不自动重跑
  });

  it('平台未配置采集链时任务置失败并记录原因（W3：链解析）', async () => {
    const store = new FakeStore();
    const summary = await runCollectTask('1', fakeLogger(), { store, retry: fastRetry });
    expect(summary).toEqual({ fetched: 0, inserted: 0, duplicated: 0 });
    expect(store.logs[0].status).toBe('failed');
    expect(store.logs[0].message).toContain('未配置采集链');
    expect(store.tasks.get('1')!.status).toBe('failed');
  });

  it('未传覆盖时按注册表链执行采集（W3 链解析接入）', async () => {
    const { registerChain } = await import('./adapters/registry.js');
    registerChain('demo_platform', [fakeAdapter([[itemA]])]);
    const store = new FakeStore();
    const summary = await runCollectTask('1', fakeLogger(), { store, retry: fastRetry });
    expect(summary).toEqual({ fetched: 1, inserted: 1, duplicated: 0 });
    expect(store.tasks.get('1')!.status).toBe('success');
  });

  it('任务已在运行（认领失败）时直接跳过', async () => {
    const store = new FakeStore();
    store.tasks.get('1')!.status = 'running';
    const summary = await runCollectTask('1', fakeLogger(), {
      store,
      adapterOverride: fakeAdapter([[itemA]]),
      retry: fastRetry,
    });
    expect(summary).toEqual({ fetched: 0, inserted: 0, duplicated: 0 });
    expect(store.logs).toHaveLength(0);
  });
});
