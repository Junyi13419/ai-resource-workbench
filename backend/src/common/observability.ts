import type { FastifyInstance } from 'fastify';

/**
 * 可观测性（W7）：结构化访问日志 + 错误日志 + 内存指标聚合
 * - 访问日志：method/path/status/duration/ip，单行 JSON，便于日志采集
 * - 错误日志：onError 钩子统一记录（含 requestId）
 * - 指标：请求计数、错误计数、按路由耗时聚合（avg/max/count），内存态快照
 * 一期不接外部 APM（Prometheus/Grafana 在部署阶段接入），暴露 /api/v1/metrics JSON 快照。
 */

/** 单路由指标桶（avgMs 为快照时计算值，不参与内部聚合） */
interface RouteBucket {
  count: number;
  errors: number;
  totalMs: number;
  maxMs: number;
  avgMs?: number;
}

/** 全局指标状态（进程内聚合） */
export interface MetricsSnapshot {
  uptimeSec: number;
  requestsTotal: number;
  /** 5xx 服务端错误计数（灰度放量决策口径） */
  errorsTotal: number;
  /** 4xx 客户端错误计数（鉴权/校验/未命中，不计入服务端错误率） */
  clientErrorsTotal: number;
  routes: Record<string, RouteBucket>;
}

const startedAt = Date.now();
const routes = new Map<string, RouteBucket>();
let requestsTotal = 0;
let errorsTotal = 0;
let clientErrorsTotal = 0;

function bucketFor(route: string): RouteBucket {
  let b = routes.get(route);
  if (!b) {
    b = { count: 0, errors: 0, totalMs: 0, maxMs: 0 };
    routes.set(route, b);
  }
  return b;
}

/** 记录一次请求完成（onResponse 钩子调用）。
 *  错误计数按最终状态码口径：onError 触发时状态码尚未定稿（抛异常时仍为 200），
 *  故统一在 onResponse 里计数——5xx 计 errorsTotal，4xx 计 clientErrorsTotal。 */
function recordRequest(route: string, status: number, durationMs: number): void {
  requestsTotal += 1;
  const b = bucketFor(route);
  b.count += 1;
  b.totalMs += durationMs;
  if (durationMs > b.maxMs) b.maxMs = durationMs;
  if (status >= 500) {
    b.errors += 1;
    errorsTotal += 1;
  } else if (status >= 400) {
    clientErrorsTotal += 1;
  }
}

/** 输出当前指标快照 */
export function snapshotMetrics(): MetricsSnapshot {
  const out: Record<string, RouteBucket> = {};
  for (const [route, b] of routes) {
    out[route] = {
      count: b.count,
      errors: b.errors,
      totalMs: b.totalMs,
      maxMs: b.maxMs,
      avgMs: b.count > 0 ? Math.round((b.totalMs / b.count) * 100) / 100 : 0,
    };
  }
  return {
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    requestsTotal,
    errorsTotal,
    clientErrorsTotal,
    routes: out,
  };
}

/** 注册可观测性钩子与 metrics 路由 */
export function registerObservability(app: FastifyInstance): void {
  // 请求开始时间（按请求存，onResponse 计算耗时）
  app.addHook('onRequest', async (req) => {
    (req as unknown as { _startAt: number })._startAt = Date.now();
  });

  // 访问日志：单行 JSON（W7 结构化日志）
  app.addHook('onResponse', async (req, reply) => {
    const startAt = (req as unknown as { _startAt?: number })._startAt ?? Date.now();
    const durationMs = Date.now() - startAt;
    const route = req.routeOptions?.url ?? req.url;
    recordRequest(route, reply.statusCode, durationMs);
    app.log.info(
      {
        ts: new Date().toISOString(),
        method: req.method,
        route,
        status: reply.statusCode,
        durationMs,
        ip: req.ip,
      },
      'access',
    );
  });

  // 错误日志：统一结构化记录（错误计数按最终状态码口径在 onResponse 完成：
  // errorsTotal 只计 5xx，4xx 计入 clientErrorsTotal）
  app.addHook('onError', async (req, reply, err) => {
    app.log.error(
      {
        ts: new Date().toISOString(),
        method: req.method,
        route: req.routeOptions?.url ?? req.url,
        status: reply.statusCode,
        err: err.message,
        stack: err.stack,
      },
      'request_error',
    );
  });

  // 指标快照端点（部署阶段可换 Prometheus 文本格式）
  app.get('/api/v1/metrics', async () => snapshotMetrics());
}
