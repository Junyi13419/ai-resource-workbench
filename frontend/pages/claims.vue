<template>
  <section class="claims">
    <div class="page-head">
      <h2>我的领取记录</h2>
      <NuxtLink to="/resources" class="back-link">← 去资源库</NuxtLink>
    </div>

    <div v-if="!isLoggedIn" class="state">
      <p>登录后可查看你的领取记录。</p>
      <NuxtLink to="/auth/login" class="btn btn-primary">去登录</NuxtLink>
    </div>

    <template v-else>
      <div v-if="loading" class="state">加载中…</div>
      <div v-else-if="errorMsg" class="state error">{{ errorMsg }}</div>
      <template v-else>
        <div v-if="claims.length === 0" class="state">还没有领取记录，去<NuxtLink to="/resources" class="inline-link">资源库</NuxtLink>领取第一个资源吧。</div>
        <ul v-else class="claim-list">
          <li v-for="c in claims" :key="c.id" class="claim-card">
            <div class="claim-main">
              <NuxtLink :to="`/resources/${c.id}`" class="claim-title">{{ c.title }}</NuxtLink>
              <div class="claim-meta">
                <span class="chip">{{ c.platform_name ?? '未知平台' }}</span>
                <span class="chip badge-claim">
                  {{ CLAIM_METHOD_LABEL[c.claim_method] ?? c.claim_method }}
                </span>
                <span v-if="c.deadline_at" class="chip">截止：{{ formatDate(c.deadline_at) }}</span>
              </div>
            </div>
            <div class="claim-time">领取于 {{ formatDateTime(c.claim_at) }}</div>
          </li>
        </ul>

        <div v-if="total > pageSize" class="pager">
          <button class="btn btn-ghost" :disabled="page <= 1" @click="load(page - 1)">上一页</button>
          <span class="pager-info">{{ page }} / {{ Math.ceil(total / pageSize) }}</span>
          <button class="btn btn-ghost" :disabled="page * pageSize >= total" @click="load(page + 1)">下一页</button>
        </div>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useConversion } from '~/composables/useConversion';
import { useAuth } from '~/composables/useAuth';
import { CLAIM_METHOD_LABEL, type ClaimRow } from '~/types/resource';

const { isLoggedIn } = useAuth();
const { listClaims, toApiError } = useConversion();

const claims = ref<ClaimRow[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = 20;
const loading = ref(false);
const errorMsg = ref('');

async function load(p = 1) {
  loading.value = true;
  errorMsg.value = '';
  try {
    const res = await listClaims(p, pageSize);
    claims.value = res.items;
    total.value = res.total;
    page.value = p;
  } catch (err) {
    errorMsg.value = toApiError(err).message;
  } finally {
    loading.value = false;
  }
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-CN');
}
function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('zh-CN');
}

onMounted(() => {
  if (isLoggedIn.value) load(1);
});
watch(isLoggedIn, (v) => {
  if (v) load(1);
});
</script>

<style scoped>
.claims {
  max-width: 860px;
  margin: 0 auto;
}
.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}
.page-head h2 {
  margin: 0;
}
.back-link {
  color: #1f4e79;
  text-decoration: none;
  font-size: 13px;
}
.state {
  text-align: center;
  padding: 60px 20px;
  color: #8a94a0;
}
.state.error {
  color: #c62828;
}
.inline-link {
  color: #1f4e79;
  text-decoration: underline;
}
.claim-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.claim-card {
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 12px;
  padding: 16px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.claim-main {
  min-width: 0;
}
.claim-title {
  font-weight: 600;
  color: #16283c;
  text-decoration: none;
  display: block;
  margin-bottom: 8px;
}
.claim-title:hover {
  color: #1f4e79;
}
.claim-meta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.chip {
  font-size: 12px;
  color: #5a6472;
  background: #f0f2f5;
  border-radius: 6px;
  padding: 3px 10px;
}
.badge-claim {
  background: #e6f4ea;
  color: #1e7e34;
  font-weight: 600;
}
.claim-time {
  font-size: 12px;
  color: #8a94a0;
  white-space: nowrap;
}
.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 24px;
}
.pager-info {
  font-size: 13px;
  color: #5a6472;
}
.btn {
  border: none;
  border-radius: 8px;
  padding: 7px 14px;
  font-size: 13px;
  cursor: pointer;
}
.btn-primary {
  background: #f0b429;
  color: #16283c;
  font-weight: 600;
  text-decoration: none;
  display: inline-block;
  padding: 9px 20px;
}
.btn-ghost {
  background: #fff;
  color: #1f4e79;
  border: 1px solid #d0d7de;
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
@media (max-width: 640px) {
  .claim-card {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
