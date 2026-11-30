<template>
  <section class="agent">
    <div class="page-head">
      <h2>智能体助手</h2>
      <span v-if="degraded" class="degrade-tag">工具直查模式</span>
    </div>

    <div class="chat-window card">
      <ul class="msg-list">
        <li v-if="messages.length === 0 && !streaming" class="msg msg-assistant">
          <div class="bubble">
            你好，我是资源助手。告诉我你想找的资源，比如「推荐免费的生图资源」或「资源 1 怎么领取」。
          </div>
        </li>
        <li v-for="(m, i) in messages" :key="i" :class="['msg', `msg-${m.role}`]">
          <div class="bubble">
            <template v-if="m.role === 'assistant' && m.streaming">
              <span class="streaming-text">{{ m.text }}<span class="cursor">▍</span></span>
            </template>
            <template v-else>{{ m.text }}</template>
            <ul v-if="m.resources && m.resources.length" class="res-list">
              <li v-for="r in m.resources" :key="r.id" class="res-card">
                <NuxtLink :to="`/resources/${r.id}`" class="res-title">{{ r.title }}</NuxtLink>
                <div class="res-meta">
                  <span class="chip">{{ r.platform_name ?? '未知平台' }}</span>
                  <span class="chip badge-claim">
                    {{ CLAIM_METHOD_LABEL[r.claim_method] ?? r.claim_method }}
                  </span>
                  <span v-if="r.deadline_at" class="chip">截止：{{ formatDate(r.deadline_at) }}</span>
                </div>
                <p v-if="r.risk_note" class="res-risk">风险提示：{{ r.risk_note }}</p>
              </li>
            </ul>
          </div>
        </li>
      </ul>

      <div class="composer">
        <input
          v-model="input"
          class="input"
          placeholder="描述你想找的资源，回车发送"
          maxlength="500"
          :disabled="streaming"
          @keyup.enter="send"
        />
        <button class="btn btn-primary" :disabled="streaming || !input.trim()" @click="send">
          {{ streaming ? '思考中…' : '发送' }}
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { CLAIM_METHOD_LABEL, type ResourceItem } from '~/types/resource';
import { useAuth } from '~/composables/useAuth';

const { token, restore } = useAuth();

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  streaming?: boolean;
  resources?: ResourceItem[];
}

const messages = ref<ChatMessage[]>([]);
const input = ref('');
const streaming = ref(false);
const degraded = ref(false);

onMounted(() => {
  restore();
});

/** 解析 SSE 文本流中的事件块 */
function parseSseBlocks(raw: string): Array<{ event: string; data: Record<string, unknown> }> {
  const out: Array<{ event: string; data: Record<string, unknown> }> = [];
  for (const block of raw.split('\n\n')) {
    const lines = block.split('\n').filter((l) => l.startsWith('event:') || l.startsWith('data:'));
    const event = lines.find((l) => l.startsWith('event:'))?.slice(6).trim();
    const dataLine = lines.find((l) => l.startsWith('data:'))?.slice(5).trim();
    if (event && dataLine) {
      try {
        out.push({ event, data: JSON.parse(dataLine) });
      } catch {
        // 忽略解析失败的块
      }
    }
  }
  return out;
}

/**
 * 发送对话：fetch + ReadableStream 消费后端 SSE。
 * 事件序列：meta → delta* → resources → done | error
 */
async function send() {
  const text = input.value.trim();
  if (!text || streaming.value) return;
  streaming.value = true;
  input.value = '';
  messages.value.push({ role: 'user', text });
  const assistant = reactive<ChatMessage>({ role: 'assistant', text: '', streaming: true });
  messages.value.push(assistant);

  try {
    // 令牌兜底：restore 异步未完成时直接读 localStorage
    const authToken = token.value ?? (import.meta.client ? localStorage.getItem('arw_token') : null);
    const res = await fetch('/api/v1/agent/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({ message: text }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: '请求失败' }));
      assistant.text = err.error ?? '请求失败';
      if (res.status === 401) {
        assistant.text = '请先登录后再使用智能体助手';
      }
      return;
    }
    if (res.headers.get('X-Degrade') === 'tool-direct') {
      degraded.value = true;
    }

    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    const resources: ResourceItem[] = [];
    let replyText = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      // SSE 以空行分隔事件块，攒够完整块再解析
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        const events = parseSseBlocks(block);
        for (const ev of events) {
          if (ev.event === 'delta') {
            const t = (ev.data.text as string) ?? '';
            replyText += t;
            assistant.text = replyText;
          } else if (ev.event === 'resources') {
            const items = (ev.data.items as ResourceItem[]) ?? [];
            resources.push(...items);
          } else if (ev.event === 'error') {
            assistant.text = (ev.data.message as string) ?? '查询失败';
          }
        }
      }
    }
    // 处理尾部残留块
    for (const ev of parseSseBlocks(buffer)) {
      if (ev.event === 'delta') {
        const t = (ev.data.text as string) ?? '';
        replyText += t;
        assistant.text = replyText;
      } else if (ev.event === 'resources') {
        const items = (ev.data.items as ResourceItem[]) ?? [];
        resources.push(...items);
      }
    }
    assistant.streaming = false;
    if (resources.length > 0) {
      assistant.resources = resources;
    }
  } catch {
    assistant.text = assistant.text || '请求出错，请稍后重试';
    assistant.streaming = false;
  } finally {
    streaming.value = false;
  }
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-CN');
}
</script>

<style scoped>
.agent {
  max-width: 760px;
  margin: 0 auto;
}
.page-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
}
.page-head h2 {
  margin: 0;
}
.degrade-tag {
  font-size: 12px;
  color: #b06000;
  background: #fef7e0;
  border-radius: 999px;
  padding: 3px 12px;
}
.card {
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 12px;
  padding: 20px;
}
.msg-list {
  list-style: none;
  margin: 0 0 16px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-height: 520px;
  overflow-y: auto;
}
.msg {
  display: flex;
}
.msg-user {
  justify-content: flex-end;
}
.msg-assistant {
  justify-content: flex-start;
}
.bubble {
  max-width: 85%;
  padding: 10px 14px;
  border-radius: 12px;
  font-size: 14px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}
.msg-user .bubble {
  background: #1f4e79;
  color: #fff;
  border-bottom-right-radius: 4px;
}
.msg-assistant .bubble {
  background: #f0f2f5;
  color: #16283c;
  border-bottom-left-radius: 4px;
}
.cursor {
  animation: blink 0.9s infinite;
}
@keyframes blink {
  50% {
    opacity: 0;
  }
}
.res-list {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.res-card {
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 10px;
  padding: 10px 12px;
}
.res-title {
  font-weight: 600;
  color: #1f4e79;
  text-decoration: none;
  display: block;
  margin-bottom: 6px;
}
.res-title:hover {
  text-decoration: underline;
}
.res-meta {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.chip {
  font-size: 11px;
  color: #5a6472;
  background: #f0f2f5;
  border-radius: 6px;
  padding: 2px 8px;
}
.badge-claim {
  background: #e6f4ea;
  color: #1e7e34;
  font-weight: 600;
}
.res-risk {
  margin: 6px 0 0;
  font-size: 12px;
  color: #b06000;
}
.composer {
  display: flex;
  gap: 10px;
}
.input {
  flex: 1;
  border: 1px solid #d0d7de;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 14px;
  outline: none;
}
.input:focus {
  border-color: #1f4e79;
}
.input:disabled {
  background: #f7f8fa;
}
.btn {
  border: none;
  border-radius: 8px;
  padding: 10px 22px;
  font-size: 14px;
  cursor: pointer;
  white-space: nowrap;
}
.btn-primary {
  background: #f0b429;
  color: #16283c;
  font-weight: 600;
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
@media (max-width: 640px) {
  .bubble {
    max-width: 95%;
  }
  .composer {
    flex-direction: column;
  }
}
</style>
