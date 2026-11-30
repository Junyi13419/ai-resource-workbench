<template>
  <section class="subs">
    <div class="page-head">
      <h2>订阅管理</h2>
      <NuxtLink to="/resources" class="back-link">← 去资源库</NuxtLink>
    </div>

    <div v-if="!isLoggedIn" class="state">
      <p>登录后可管理你的订阅，有更新时可第一时间获知。</p>
      <NuxtLink to="/auth/login" class="btn btn-primary">去登录</NuxtLink>
    </div>

    <template v-else>
      <div class="sub-form card">
        <h3>新增订阅</h3>
        <p class="form-desc">
          订阅平台或标签的更新。格式：platform:平台名（如 platform:deepseek）或 tag:标签（如 tag:生图）。
        </p>
        <div class="form-row">
          <input
            v-model="target"
            class="input"
            placeholder="platform:deepseek 或 tag:生图"
            maxlength="100"
            @keyup.enter="doAdd"
          />
          <button class="btn btn-primary" :disabled="adding" @click="doAdd">
            {{ adding ? '提交中…' : '订阅' }}
          </button>
        </div>
        <p v-if="formMsg" :class="['form-msg', formOk ? 'ok' : 'err']">{{ formMsg }}</p>
      </div>

      <div v-if="loading" class="state">加载中…</div>
      <div v-else-if="errorMsg" class="state error">{{ errorMsg }}</div>
      <template v-else>
        <div v-if="subs.length === 0" class="state">还没有订阅，在上方添加一个平台或标签订阅。</div>
        <ul v-else class="sub-list">
          <li v-for="s in subs" :key="s.id" class="sub-card">
            <div class="sub-main">
              <span class="sub-plan">{{ s.plan }}</span>
              <span class="chip">
                {{ s.plan.startsWith('platform:') ? '平台' : '标签' }}
              </span>
            </div>
            <div class="sub-meta">
              <span>创建于 {{ formatDateTime(s.created_at) }}</span>
              <button class="btn btn-ghost btn-sm" :disabled="removing === s.id" @click="doRemove(s.id)">
                {{ removing === s.id ? '取消中…' : '取消订阅' }}
              </button>
            </div>
          </li>
        </ul>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useConversion } from '~/composables/useConversion';
import { useAuth } from '~/composables/useAuth';
import type { SubscriptionRow } from '~/types/resource';

const { isLoggedIn } = useAuth();
const { listSubscriptions, addSubscription, removeSubscription, toApiError } = useConversion();

const subs = ref<SubscriptionRow[]>([]);
const target = ref('');
const adding = ref(false);
const removing = ref('');
const loading = ref(false);
const errorMsg = ref('');
const formMsg = ref('');
const formOk = ref(false);

async function load() {
  loading.value = true;
  errorMsg.value = '';
  try {
    const res = await listSubscriptions();
    subs.value = res.items;
  } catch (err) {
    errorMsg.value = toApiError(err).message;
  } finally {
    loading.value = false;
  }
}

async function doAdd() {
  const t = target.value.trim();
  if (!/^(platform|tag):[A-Za-z0-9_\-一-龥]+$/.test(t)) {
    formOk.value = false;
    formMsg.value = '格式需为 platform:名称 或 tag:标签（不含空格与特殊符号）';
    return;
  }
  adding.value = true;
  formMsg.value = '';
  try {
    const res = await addSubscription(t);
    if (res.duplicated) {
      formOk.value = true;
      formMsg.value = '该订阅已存在';
    } else {
      formOk.value = true;
      formMsg.value = '订阅成功';
      target.value = '';
    }
    await load();
  } catch (err) {
    formOk.value = false;
    formMsg.value = toApiError(err).message;
  } finally {
    adding.value = false;
  }
}

async function doRemove(id: string) {
  removing.value = id;
  try {
    await removeSubscription(id);
    await load();
  } catch (err) {
    errorMsg.value = toApiError(err).message;
  } finally {
    removing.value = '';
  }
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('zh-CN');
}

onMounted(() => {
  if (isLoggedIn.value) load();
});
watch(isLoggedIn, (v) => {
  if (v) load();
});
</script>

<style scoped>
.subs {
  max-width: 760px;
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
.card {
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 12px;
  padding: 20px;
  margin-bottom: 20px;
}
.card h3 {
  margin: 0 0 8px;
  font-size: 15px;
}
.form-desc {
  margin: 0 0 14px;
  font-size: 13px;
  color: #5a6472;
  line-height: 1.5;
}
.form-row {
  display: flex;
  gap: 10px;
}
.input {
  flex: 1;
  border: 1px solid #d0d7de;
  border-radius: 8px;
  padding: 9px 12px;
  font-size: 13px;
  outline: none;
}
.input:focus {
  border-color: #1f4e79;
}
.form-msg {
  margin: 10px 0 0;
  font-size: 12px;
}
.form-msg.ok {
  color: #1e7e34;
}
.form-msg.err {
  color: #c62828;
}
.sub-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sub-card {
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 12px;
  padding: 14px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.sub-main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.sub-plan {
  font-weight: 600;
  color: #16283c;
  font-size: 14px;
}
.chip {
  font-size: 12px;
  color: #5a6472;
  background: #f0f2f5;
  border-radius: 6px;
  padding: 3px 10px;
}
.sub-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: #8a94a0;
  white-space: nowrap;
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
  white-space: nowrap;
}
.btn-ghost {
  background: #fff;
  color: #c62828;
  border: 1px solid #e5b8b8;
}
.btn-sm {
  padding: 5px 12px;
  font-size: 12px;
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
@media (max-width: 640px) {
  .sub-card {
    flex-direction: column;
    align-items: flex-start;
  }
  .form-row {
    flex-direction: column;
  }
}
</style>
