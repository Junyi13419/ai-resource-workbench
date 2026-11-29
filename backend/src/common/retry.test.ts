import { describe, expect, it } from 'vitest';
import { RetryExhaustedError, withRetry } from './retry.js';

/** 记录每次 sleep 的假时钟，避免真实等待 */
function fakeSleep(log: number[]) {
  return (ms: number) => {
    log.push(ms);
    return Promise.resolve();
  };
}

describe('withRetry（拍板 C-5：3 次重试、指数退避 1min/5min/30min）', () => {
  it('首次成功时不重试、不等待', async () => {
    const sleeps: number[] = [];
    const result = await withRetry(async (attempt) => ({ attempt }), {
      retries: 3,
      backoffDelaysMs: [60_000, 300_000, 1_800_000],
      sleep: fakeSleep(sleeps),
    });
    expect(result).toEqual({ attempt: 1 });
    expect(sleeps).toEqual([]);
  });

  it('失败两次后成功，按 1min/5min 退避', async () => {
    const sleeps: number[] = [];
    let calls = 0;
    const result = await withRetry(async () => {
      calls++;
      if (calls < 3) throw new Error('网络抖动');
      return 'ok';
    }, {
      retries: 3,
      backoffDelaysMs: [60_000, 300_000, 1_800_000],
      sleep: fakeSleep(sleeps),
    });
    expect(result).toBe('ok');
    expect(calls).toBe(3);
    expect(sleeps).toEqual([60_000, 300_000]);
  });

  it('重试耗尽抛 RetryExhaustedError，退避序列为 1min/5min/30min', async () => {
    const sleeps: number[] = [];
    const retries: Array<[number, number]> = [];
    await expect(
      withRetry(async () => {
        throw new Error('持续失败');
      }, {
        retries: 3,
        backoffDelaysMs: [60_000, 300_000, 1_800_000],
        onRetry: (_err, attempt, delay) => retries.push([attempt, delay]),
        sleep: fakeSleep(sleeps),
      }),
    ).rejects.toBeInstanceOf(RetryExhaustedError);
    expect(sleeps).toEqual([60_000, 300_000, 1_800_000]);
    expect(retries).toEqual([[1, 60_000], [2, 300_000], [3, 1_800_000]]);
  });

  it('退避数组不足时取最后一项兜底', async () => {
    const sleeps: number[] = [];
    await expect(
      withRetry(async () => {
        throw new Error('x');
      }, {
        retries: 3,
        backoffDelaysMs: [1_000],
        sleep: fakeSleep(sleeps),
      }),
    ).rejects.toBeInstanceOf(RetryExhaustedError);
    expect(sleeps).toEqual([1_000, 1_000, 1_000]);
  });
});
