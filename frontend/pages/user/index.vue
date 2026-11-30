<template>
  <section class="user">
    <div v-if="!isLoggedIn" class="login-prompt">
      <div class="prompt-card">
        <h2>登录后查看额度</h2>
        <p class="sub">登录后，您的导流额度将按账号维度统计，不与匿名 IP 共享（拍板 A-5）。</p>
        <div class="prompt-actions">
          <NuxtLink to="/auth/login" class="btn btn-primary">去登录</NuxtLink>
          <NuxtLink to="/auth/register" class="btn btn-ghost">注册账号</NuxtLink>
        </div>
      </div>
    </div>

    <template v-else>
      <div class="user-head">
        <h2>用户中心</h2>
        <span class="username">{{ user?.username }}</span>
      </div>

      <div class="quota-card">
        <h3>今日导流额度</h3>
        <div class="quota-main">
          <div class="quota-num">
            <span class="quota-remaining">{{ quota.remaining }}</span>
            <span class="quota-total"> / {{ quota.dailyLimit }}</span>
          </div>
          <div class="quota-label">剩余可用次数</div>
        </div>
        <div class="quota-bar">
          <div class="quota-bar-inner" :style="{ width: quotaPercent + '%' }" />
        </div>
        <div class="quota-meta">
          <span>已用 {{ quota.used }} 次</span>
          <span>统计维度：{{ quota.dimension === 'user' ? '账号' : 'IP' }}</span>
          <span>重置时间：{{ resetText }}</span>
        </div>
        <p v-if="quotaError" class="quota-error">{{ quotaError }}</p>
      </div>

      <div class="entries-card">
        <NuxtLink to="/claims" class="entry">
          <span class="entry-title">领取记录</span>
          <span class="entry-desc">查看你已领取的资源</span>
        </NuxtLink>
        <NuxtLink to="/subscriptions" class="entry">
          <span class="entry-title">订阅管理</span>
          <span class="entry-desc">管理平台与标签订阅</span>
        </NuxtLink>
        <NuxtLink to="/agent" class="entry">
          <span class="entry-title">智能体助手</span>
          <span class="entry-desc">对话式查找与领取指引</span>
        </NuxtLink>
      </div>

      <div class="tips-card">
        <h3>额度说明</h3>
        <ul class="tips">
          <li>免登录用户按客户端 IP 统计每日导流次数（默认 20 次/日）。</li>
          <li>登录后按账号统计，额度独立，不与匿名 IP 共享。</li>
          <li>额度于每日 0 点重置，导流跳转会消耗 1 次额度。</li>
        </ul>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { apiGet, toApiError } from '~/composables/useApi';

const { user, isLoggedIn, token, restore } = useAuth();

const quota = ref({ dailyLimit: 20, used: 0, remaining: 20, dimension: 'ip', resetAt: '' });
const quotaError = ref('');

const quotaPercent = computed(() => {
  if (!quota.value.dailyLimit) return 0;
  return Math.min(100, Math.round((quota.value.used / quota.value.dailyLimit) * 100));
});

const resetText = computed(() => {
  if (!quota.value.resetAt) return '—';
  return new Date(quota.value.resetAt).toLocaleString('zh-CN', { hour: '2-digit', minute: '2-digit' });
});

async function loadQuota() {
  quotaError.value = '';
  try {
    const data = await apiGet<typeof quota.value>('/api/v1/redirect/quota', undefined, { token: token.value ?? undefined });
    quota.value = data;
  } catch (err) {
    quotaError.value = toApiError(err).message;
  }
}

onMounted(async () => {
  await restore();
  if (isLoggedIn.value) {
    await loadQuota();
  }
});

watch(isLoggedIn, (v) => {
  if (v) loadQuota();
});
</script>

<style scoped>
.user {
  max-width: 720px;
  margin: 0 auto;
}
.login-prompt {
  padding-top: 40px;
}
.prompt-card,
.quota-card,
.tips-card {
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 14px;
  padding: 24px;
}
.prompt-card h2,
.user-head h2,
.quota-card h3,
.tips-card h3 {
  margin: 0 0 8px;
}
.sub {
  color: #5a6472;
  font-size: 13px;
  line-height: 1.6;
  margin: 0 0 18px;
}
.prompt-actions {
  display: flex;
  gap: 12px;
}
.user-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}
.user-head h2 {
  margin: 0;
}
.username {
  font-size: 13px;
  color: #5a6472;
  background: #f0f2f5;
  border-radius: 999px;
  padding: 3px 12px;
}
.quota-card {
  margin-bottom: 18px;
}
.entries-card {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-bottom: 18px;
}
.entry {
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 12px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-decoration: none;
  transition: border-color 0.15s;
}
.entry:hover {
  border-color: #1f4e79;
}
.entry-title {
  font-size: 14px;
  font-weight: 600;
  color: #16283c;
}
.entry-desc {
  font-size: 12px;
  color: #8a94a0;
}
@media (max-width: 640px) {
  .entries-card {
    grid-template-columns: 1fr;
  }
}
.quota-main {
  text-align: center;
  margin-bottom: 16px;
}
.quota-num {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 4px;
}
.quota-remaining {
  font-size: 44px;
  font-weight: 700;
  color: #1f4e79;
}
.quota-total {
  font-size: 18px;
  color: #8a94a0;
}
.quota-label {
  font-size: 13px;
  color: #8a94a0;
  margin-top: 2px;
}
.quota-bar {
  height: 8px;
  background: #f0f2f5;
  border-radius: 999px;
  overflow: hidden;
  margin-bottom: 12px;
}
.quota-bar-inner {
  height: 100%;
  background: linear-gradient(90deg, #f0b429, #e07b39);
  border-radius: 999px;
  transition: width 0.3s;
}
.quota-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 12px;
  color: #8a94a0;
}
.quota-error {
  margin: 12px 0 0;
  color: #c62828;
  font-size: 12px;
}
.tips {
  margin: 0;
  padding-left: 18px;
  color: #5a6472;
  font-size: 13px;
  line-height: 1.8;
}
.btn {
  display: inline-block;
  border: none;
  border-radius: 8px;
  padding: 9px 20px;
  font-size: 14px;
  text-decoration: none;
  cursor: pointer;
}
.btn-primary {
  background: #f0b429;
  color: #16283c;
  font-weight: 600;
}
.btn-ghost {
  background: #fff;
  color: #1f4e79;
  border: 1px solid #d5dbe2;
}
</style>
