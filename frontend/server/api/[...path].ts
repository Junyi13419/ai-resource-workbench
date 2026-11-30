// /api/* → 后端的转发兜底路由
// 背景：Nuxt 3.21 下 devServer.proxy 未生效（请求被 Nuxt 路由捕获返回 404），
// 本 catch-all server route 在 dev 与 build 后均生效，SSE 走 ReadableStream 流式转发。
// 实现要点：不走 h3 的 readBody/event.headers（Web Headers 封装在部分版本下
// Object.entries 为空、parseAs 行为不稳定），直接操作 node req/res 拿原始流。
// W8 生产加固：后端地址支持 BACKEND_ORIGIN 环境变量注入（默认本机 3000）。
import { defineEventHandler, getRequestURL } from 'h3';

const BACKEND = process.env.BACKEND_ORIGIN ?? 'http://127.0.0.1:3000';

// hop-by-hop / 由 fetch 自动计算的头，转发时剔除
// （content-length 必须剔除，否则与实际转发 body 长度不一致）
const SKIP_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'content-length',
  'accept-encoding',
]);

const SKIP_RESPONSE_HEADERS = new Set([
  'transfer-encoding',
  'connection',
  'content-encoding',
  'content-length',
  'keep-alive',
  'upgrade',
]);

export default defineEventHandler(async (event) => {
  const { pathname, search } = getRequestURL(event);
  const target = `${BACKEND}${pathname}${search}`;
  const method = event.method;
  const hasBody = method !== 'GET' && method !== 'HEAD';

  // 请求头：从 node 原始 req.headers 构建，剔除冲突头
  const reqHeaders: Record<string, string> = {};
  for (const [key, value] of Object.entries(event.node.req.headers)) {
    if (SKIP_REQUEST_HEADERS.has(key.toLowerCase())) continue;
    reqHeaders[key] = Array.isArray(value) ? value.join(', ') : String(value);
  }

  // 请求体：直接从 node 流读原始字符串，避免 h3 readBody 封装的不确定性
  const bodyText = hasBody ? await readRawBody(event.node.req) : undefined;

  try {
    const res = await fetch(target, {
      method,
      headers: reqHeaders,
      body: bodyText,
    });

    event.node.res.statusCode = res.status;
    res.headers.forEach((value, key) => {
      if (!SKIP_RESPONSE_HEADERS.has(key.toLowerCase())) {
        event.node.res.setHeader(key, value);
      }
    });

    if (!res.body) {
      event.node.res.end();
      return null;
    }
    // 流式回写响应体（SSE 依赖 ReadableStream 持续推送）
    return res.body as unknown as Body;
  } catch (err) {
    event.node.res.statusCode = 502;
    event.node.res.end(`{"error":true,"message":"后端不可达: ${(err as Error).message}"}`);
    return null;
  }
});

// 从 node IncomingMessage 流式读取原始 body
function readRawBody(req: import('node:http').IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
