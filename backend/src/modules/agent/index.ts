import type { FastifyInstance } from 'fastify';
import type { ResourceStore } from '../resources/store.js';
import { createPgResourceStore } from '../resources/store.js';
import { runAgent, toResourceCard, type AgentState } from './orchestrator.js';
import { AGENT_SYSTEM_PROMPT } from './prompt.js';
import { loadConfig } from '../../config/index.js';
import { verifyAuthToken } from '../user/token.js';

/**
 * 智能体模块（W5：状态图编排 + 四类工具白名单 + Prompt + SSE 流式）
 * 降级链路：模型不可用 → 工具直查降级（X-Degrade: tool-direct，拍板 D-3）。
 *
 * 路由：
 * - POST /api/v1/agent/chat  对话入口（SSE 流式，需登录 Bearer 鉴权）
 * 事件序列：meta → delta* → resources → done | error
 */

/** SSE 事件写入器 */
interface SseWriter {
  writeEvent(event: string, data: unknown): void;
}

function sseFormat(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** 从请求头解析 Bearer 令牌并验签，成功返回 payload，失败返回 null */
function extractAuth(req: { headers: Record<string, unknown> }, secret: string) {
  const raw = req.headers.authorization;
  if (typeof raw !== 'string' || !raw.startsWith('Bearer ')) return null;
  try {
    return verifyAuthToken(raw.slice('Bearer '.length), secret);
  } catch {
    return null;
  }
}

/** 推送 SSE 事件并保留完整状态（用于 done 事件回传） */
export async function streamAgent(state: AgentState, sse: SseWriter): Promise<void> {
  // meta：会话元信息（含降级标记）
  sse.writeEvent('meta', {
    intent: state.intent,
    degraded: state.degraded,
    degrade: state.degraded ? 'tool-direct' : null,
    toolCalls: state.toolCalls.map((c) => c.name),
  });

  // delta*：回复文本按行分块流式输出
  const lines = state.reply.split('\n');
  for (const line of lines) {
    sse.writeEvent('delta', { text: line });
  }

  // resources：工具命中的资源卡片（去重）
  const seen = new Set<string>();
  const resources = state.toolResults
    .flatMap((r) => r.items)
    .filter((r) => (seen.has(String(r.id)) ? false : (seen.add(String(r.id)), true)))
    .slice(0, 10)
    .map(toResourceCard);
  if (resources.length > 0) {
    sse.writeEvent('resources', { items: resources });
  }

  // done | error：终态事件
  const failed = state.toolResults.filter((r) => r.error);
  if (failed.length > 0 && state.toolResults.every((r) => r.error)) {
    sse.writeEvent('error', { message: failed[0].error ?? '查询失败' });
  } else {
    sse.writeEvent('done', { reply: state.reply, rounds: state.rounds });
  }
}

/** 工厂：支持注入 ResourceStore 便于路由层单测（FakeStore） */
export function createAgentPlugin(store: ResourceStore) {
  return async function agent(app: FastifyInstance): Promise<void> {
    const authSecret = loadConfig().redirect.secret;

    /** 对话入口：POST /api/v1/agent/chat { message }（需登录） */
    app.post<{ Body: { message?: string } }>('/api/v1/agent/chat', async (req, reply) => {
      // 鉴权：未登录/令牌无效一律 401（W7 安全加固）
      if (!extractAuth(req, authSecret)) {
        return reply.code(401).send({ error: '未登录或令牌无效' });
      }
      const message = req.body?.message?.trim();
      if (!message || message.length > 500) {
        return reply.code(400).send({ error: 'message 必填，长度 1-500' });
      }

      // SSE 响应头
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        // 降级标记（拍板 D-3：模型不可用时工具直查）
        'X-Degrade': 'tool-direct',
      });
      reply.raw.write(': connected\n\n');

      const sse: SseWriter = {
        writeEvent(event, data) {
          reply.raw.write(sseFormat(event, data));
        },
      };

      try {
        const state = await runAgent(store, message);
        await streamAgent(state, sse);
      } catch (err) {
        sse.writeEvent('error', {
          message: err instanceof Error ? err.message : '智能体处理失败',
        });
      } finally {
        reply.raw.end();
      }
    });

    // 预留：GET 探活（保留原占位路由语义）
    app.get('/api/v1/agent', async () => ({
      status: 'ready',
      module: 'agent',
      systemPrompt: AGENT_SYSTEM_PROMPT.slice(0, 32) + '…',
    }));
  };
}

/** 默认入口：PG Store 注入（生产注册） */
export default async function agent(app: FastifyInstance): Promise<void> {
  return createAgentPlugin(createPgResourceStore())(app);
}
