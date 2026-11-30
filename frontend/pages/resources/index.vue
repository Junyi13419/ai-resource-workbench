<template>
  <section class="resources">
    <div class="page-head">
      <h2>资源库</h2>
      <p class="sub">共 {{ total }} 条已收录资源，支持多维筛选与导流跳转。</p>
    </div>

    <!-- 筛选区 -->
    <div class="filters">
      <select v-model="filters.platform" class="select" @change="applyFilters">
        <option value="">全部平台</option>
        <option v-for="p in platforms" :key="p.id" :value="p.name">{{ p.name }}</option>
      </select>
      <select v-model="filters.claimMethod" class="select" @change="applyFilters">
        <option value="">全部领取方式</option>
        <option v-for="(label, key) in CLAIM_METHOD_LABEL" :key="key" :value="key">{{ label }}</option>
      </select>
      <select v-model="filters.region" class="select" @change="applyFilters">
        <option value="">全部地区</option>
        <option value="domestic">国内</option>
        <option value="overseas">海外</option>
      </select>
      <select v-model="filters.sort" class="select" @change="applyFilters">
        <option v-for="(label, key) in SORT_LABEL" :key="key" :value="key">{{ label }}</option>
      </select>
      <label class="search-box">
        <input v-model="keyword" class="input" placeholder="搜索资源标题…" @keyup.enter="applyFilters" />
        <button class="btn btn-primary" @click="applyFilters">搜索</button>
      </label>
    </div>

    <!-- 列表 -->
    <div v-if="loading" class="state">加载中…</div>
    <div v-else-if="errorMsg" class="state error">{{ errorMsg }}</div>
    <div v-else-if="items.length === 0" class="state empty">暂无符合条件的资源。</div>
    <div v-else class="card-list">
      <NuxtLink
        v-for="item in items"
        :key="item.id"
        :to="`/resources/${item.id}`"
        class="card"
      >
        <div class="card-head">
          <span class="card-title">{{ item.title }}</span>
          <span class="badge" :class="`badge-${item.claim_method}`">
            {{ CLAIM_METHOD_LABEL[item.claim_method] ?? item.claim_method ?? '未知' }}
          </span>
        </div>
        <div class="card-meta">
          <span class="chip">{{ item.platform_name }}</span>
          <span v-if="item.region" class="chip">{{ REGION_LABEL[item.region] }}</span>
          <span v-if="item.deadline_at" class="chip chip-deadline">截止 {{ formatDate(item.deadline_at) }}</span>
        </div>
        <div v-if="item.quota_desc" class="card-desc">{{ item.quota_desc }}</div>
      </NuxtLink>
    </div>

    <!-- 分页 -->
    <div v-if="total > pageSize" class="pager">
      <button class="btn" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
      <span class="pager-info">第 {{ page }} / {{ totalPages }} 页</span>
      <button class="btn" :disabled="page >= totalPages" @click="goPage(page + 1)">下一页</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { apiGet, toApiError } from '~/composables/useApi';
import {
  CLAIM_METHOD_LABEL,
  REGION_LABEL,
  SORT_LABEL,
  type ResourceItem,
  type ResourceListResult,
} from '~/types/resource';

const route = useRoute();
const items = ref<ResourceItem[]>([]);
const total = ref(0);
const platforms = ref<Array<{ id: number; name: string }>>([]);
const loading = ref(true);
const errorMsg = ref('');

const page = ref(1);
const pageSize = ref(10);
const keyword = ref('');

const filters = reactive({
  platform: '',
  claimMethod: '',
  region: '',
  sort: 'newest',
  tag: '',
});

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));

function applyFilters() {
  page.value = 1;
  load();
}

function goPage(p: number) {
  page.value = p;
  load();
}

async function loadPlatforms() {
  try {
    const data = await apiGet<{ items: Array<{ id: number; name: string }> }>('/api/v1/platforms');
    platforms.value = data.items ?? [];
  } catch {
    /* 平台列表加载失败不阻塞列表 */
  }
}

async function load() {
  loading.value = true;
  errorMsg.value = '';
  try {
    const data = await apiGet<ResourceListResult>('/api/v1/resources', {
      platform: filters.platform,
      claimMethod: filters.claimMethod,
      region: filters.region,
      tag: filters.tag,
      sort: filters.sort,
      page: page.value,
      pageSize: pageSize.value,
    });
    items.value = data.items ?? [];
    total.value = data.total ?? 0;
  } catch (err) {
    errorMsg.value = toApiError(err).message;
    items.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-CN');
}

onMounted(async () => {
  // 支持从首页标签点击带 tag 进入
  const tag = route.query.tag as string | undefined;
  if (tag) filters.tag = tag;
  await loadPlatforms();
  await load();
});

watch(
  () => route.query.tag,
  (tag) => {
    if (tag) {
      filters.tag = tag as string;
      page.value = 1;
      load();
    }
  },
);
</script>

<style scoped>
.resources {
  max-width: 1080px;
  margin: 0 auto;
}
.page-head {
  margin-bottom: 18px;
}
.page-head h2 {
  margin: 0 0 4px;
}
.sub {
  margin: 0;
  color: #8a94a0;
  font-size: 13px;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 18px;
  align-items: center;
}
.select,
.input {
  border: 1px solid #d5dbe2;
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 13px;
  background: #fff;
  outline: none;
}
.select:focus,
.input:focus {
  border-color: #1f4e79;
}
.search-box {
  display: flex;
  gap: 8px;
  margin-left: auto;
}
.search-box .input {
  width: 200px;
}
.btn {
  border: none;
  border-radius: 8px;
  padding: 8px 16px;
  font-size: 13px;
  cursor: pointer;
}
.btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.btn-primary {
  background: #f0b429;
  color: #16283c;
  font-weight: 600;
}
.card-list {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 14px;
}
.card {
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 12px;
  padding: 16px;
  text-decoration: none;
  color: inherit;
  transition: box-shadow 0.15s, transform 0.15s;
}
.card:hover {
  box-shadow: 0 4px 12px rgba(31, 78, 121, 0.12);
  transform: translateY(-1px);
}
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}
.card-title {
  font-weight: 600;
  font-size: 15px;
  color: #16283c;
}
.badge {
  flex-shrink: 0;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}
.badge-free {
  background: #e6f4ea;
  color: #1e7e34;
}
.badge-points {
  background: #e8f0fe;
  color: #1967d2;
}
.badge-code {
  background: #fef7e0;
  color: #b06000;
}
.badge-vip {
  background: #f3e8fd;
  color: #7b1fa2;
}
.card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.chip {
  font-size: 12px;
  color: #5a6472;
  background: #f0f2f5;
  border-radius: 6px;
  padding: 2px 8px;
}
.chip-deadline {
  color: #b06000;
  background: #fef7e0;
}
.card-desc {
  font-size: 13px;
  color: #5a6472;
  line-height: 1.5;
}
.state {
  text-align: center;
  padding: 60px 20px;
  color: #8a94a0;
}
.state.error {
  color: #c62828;
}
.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-top: 24px;
}
.pager .btn {
  border: 1px solid #d5dbe2;
  background: #fff;
}
.pager-info {
  font-size: 13px;
  color: #5a6472;
}
@media (max-width: 768px) {
  .card-list {
    grid-template-columns: 1fr;
  }
  .search-box {
    margin-left: 0;
    width: 100%;
  }
  .search-box .input {
    flex: 1;
    width: auto;
  }
}
</style>
