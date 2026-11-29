import type { FastifyInstance } from 'fastify';

/**
 * 智能体模块（W5：LangGraph 编排 + 四类工具白名单 + Prompt + SSE 流式 + pgvector 召回）
 * 降级链路：模型不可用 → 工具直查降级（X-Degrade: tool-direct）
 */
export default async function agent(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/agent', async () => ({
    status: 'placeholder',
    module: 'agent',
    note: 'W5 实现智能体对话与工具调用',
  }));
}
