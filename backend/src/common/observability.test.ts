import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerObservability, snapshotMetrics } from './observability.js';

describe('可观测性（W7：访问日志/错误日志/指标聚合）', () => {
  it('metrics 端点暴露请求计数与路由耗时聚合', async () => {
    const app = Fastify({ logger: false });
    registerObservability(app);
    app.get('/api/v1/ping', async () => ({ ok: true }));

    await app.inject({ method: 'GET', url: '/api/v1/ping' });
    await app.inject({ method: 'GET', url: '/api/v1/ping' });

    const res = await app.inject({ method: 'GET', url: '/api/v1/metrics' });
    expect(res.statusCode).toBe(200);
    const data = res.json();
    // 快照在当前请求完成前生成，不计入自身：2 次 ping
    expect(data.requestsTotal).toBe(2);
    expect(data.routes['/api/v1/ping'].count).toBe(2);
    expect(data.routes['/api/v1/ping'].errors).toBe(0);
    expect(data.routes['/api/v1/ping'].avgMs).toBeGreaterThanOrEqual(0);
    expect(data.uptimeSec).toBeGreaterThanOrEqual(0);
    await app.close();
  });

  it('5xx 响应计入路由错误数', async () => {
    const app = Fastify({ logger: false });
    registerObservability(app);
    app.get('/api/v1/boom', async () => {
      throw new Error('boom');
    });

    const before = snapshotMetrics();
    await app.inject({ method: 'GET', url: '/api/v1/boom' });

    const res = await app.inject({ method: 'GET', url: '/api/v1/metrics' });
    const data = res.json();
    expect(data.errorsTotal - before.errorsTotal).toBe(1);
    expect(data.routes['/api/v1/boom'].errors).toBe(1);
    await app.close();
  });

  it('4xx 客户端错误计入 clientErrorsTotal，不计入 errorsTotal', async () => {
    const app = Fastify({ logger: false });
    registerObservability(app);
    app.get('/api/v1/denied', async (_req, reply) => {
      return reply.code(401).send({ error: 'unauthorized' });
    });

    const before = snapshotMetrics();
    await app.inject({ method: 'GET', url: '/api/v1/denied' });
    const res = await app.inject({ method: 'GET', url: '/api/v1/metrics' });
    const data = res.json();
    expect(data.errorsTotal - before.errorsTotal).toBe(0);
    expect(data.clientErrorsTotal - before.clientErrorsTotal).toBe(1);
    await app.close();
  });

  it('snapshotMetrics 初始快照结构完整', () => {
    const snap = snapshotMetrics();
    expect(snap).toHaveProperty('uptimeSec');
    expect(snap).toHaveProperty('requestsTotal');
    expect(snap).toHaveProperty('errorsTotal');
    expect(snap).toHaveProperty('routes');
  });
});
