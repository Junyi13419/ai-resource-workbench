/**
 * 重试工具（common-kernel）
 * 拍板 C-5：采集重试定为 3 次、指数退避（1min/5min/30min），仍失败转告警并写入失败队列等待人工补采。
 * 本模块只负责「重试 + 退避 + 最终抛错」，告警与失败队列由调用方（采集器）承接。
 */

export interface RetryOptions {
  /** 重试次数（不含首次尝试） */
  retries: number;
  /** 每次失败后的等待间隔（毫秒），按失败次序取用，超出长度时取最后一项 */
  backoffDelaysMs: number[];
  /** 每次重试前的回调（用于记录重试日志） */
  onRetry?: (err: unknown, failedAttempt: number, nextDelayMs: number) => void;
  /** 可注入的 sleep，便于单测；默认真实 setTimeout */
  sleep?: (ms: number) => Promise<void>;
}

/** 重试耗尽后抛出，保留最后一次错误供上层转告警 */
export class RetryExhaustedError extends Error {
  constructor(
    public readonly retries: number,
    public readonly lastError: unknown,
  ) {
    super(`重试 ${retries} 次后仍失败：${String(lastError)}`);
    this.name = 'RetryExhaustedError';
  }
}

/**
 * 带指数退避的重试执行器。
 * 总尝试次数 = retries + 1；每次失败后等待 backoffDelaysMs[失败次序]，全部失败抛 RetryExhaustedError。
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: RetryOptions,
): Promise<T> {
  const sleep =
    opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let lastError: unknown;
  for (let attempt = 1; attempt <= opts.retries + 1; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      if (attempt > opts.retries) break;
      const nextDelayMs =
        opts.backoffDelaysMs[attempt - 1] ??
        opts.backoffDelaysMs[opts.backoffDelaysMs.length - 1] ??
        0;
      opts.onRetry?.(err, attempt, nextDelayMs);
      await sleep(nextDelayMs);
    }
  }
  throw new RetryExhaustedError(opts.retries, lastError);
}
