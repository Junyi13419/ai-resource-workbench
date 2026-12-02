<template>
  <section class="softwares">
    <div class="page-head">
      <h2>软件大全</h2>
      <p class="sub">收录全品类软件，支持按品类筛选与关键词搜索，点击「官网」经工作台安全导流访问。</p>
    </div>

    <!-- 筛选区：品类 Tab + 搜索 + 排序 -->
    <div class="filters">
      <div class="tabs">
        <button
          :class="['tab', { 'tab-active': activeCategory === '' }]"
          @click="switchCategory('')"
        >
          全部
        </button>
        <button
          v-for="c in categories"
          :key="c.value"
          :class="['tab', { 'tab-active': activeCategory === c.value }]"
          @click="switchCategory(c.value)"
        >
          {{ c.name }}
          <span v-if="c.count" class="tab-count">{{ c.count }}</span>
        </button>
      </div>
      <label class="search-box">
        <input v-model="keyword" class="input" placeholder="搜索软件名称或简介…" @keyup.enter="applyFilters" />
        <button class="btn btn-primary" @click="applyFilters">搜索</button>
      </label>
      <select v-model="sort" class="select" @change="applyFilters">
        <option v-for="(label, key) in SORT_LABEL" :key="key" :value="key">{{ label }}</option>
      </select>
    </div>

    <!-- 列表 -->
    <div v-if="loading" class="state">加载中…</div>
    <div v-else-if="errorMsg" class="state error">
      <p>{{ errorMsg }}</p>
      <button class="btn btn-retry" @click="load">重试</button>
    </div>
    <div v-else-if="items.length === 0" class="state empty">暂无符合条件的软件。</div>
    <div v-else class="card-list">
      <NuxtLink
        v-for="item in items"
        :key="item.id"
        :to="`/softwares/${item.id}`"
        class="card"
      >
        <div class="card-head">
          <div class="card-title-row">
            <img v-if="item.icon_url" :src="item.icon_url" :alt="item.name" class="card-icon" loading="lazy" />
            <span class="card-title">{{ item.name }}</span>
          </div>
          <span class="badge">{{ item.category_name || item.category }}</span>
        </div>
        <div v-if="item.description" class="card-desc">{{ item.description }}</div>
        <div v-if="item.platforms && item.platforms.length" class="card-meta">
          <span v-for="p in item.platforms" :key="p" class="chip">{{ p }}</span>
        </div>
        <div v-if="item.official_url" class="card-foot">
          <button
            class="btn btn-primary btn-outlink"
            :disabled="visitingId === item.id"
            @click.prevent.stop="onVisit(item)"
          >
            {{ visitingId === item.id ? '跳转中…' : '官网' }}
          </button>
        </div>
      </NuxtLink>
    </div>

    <p v-if="outlinkError" class="outlink-error">{{ outlinkError }}</p>

    <!-- 分页 -->
    <div v-if="total > pageSize" class="pager">
      <button class="btn" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
      <span class="pager-info">第 {{ page }} / {{ totalPages }} 页</span>
      <button class="btn" :disabled="page >= totalPages" @click="goPage(page + 1)">下一页</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useSoftwareApi } from '~/composables/useSoftwareApi';
import { SOFTWARE_SORT_LABEL, type SoftwareItem } from '~/types/software';

const { listSoftwares, listCategories, getOutlink, toApiError } = useSoftwareApi();

const items = ref<SoftwareItem[]>([]);
const total = ref(0);
const loading = ref(true);
const errorMsg = ref('');

const page = ref(1);
const pageSize = ref(10);
const keyword = ref('');
const sort = ref('newest');
const activeCategory = ref('');

/** 品类筛选 Tab 数据源（value 为品类编码/id，由后端字典表决定）【待确认：筛选参数按 id 还是 code 传】 */
const categories = ref<Array<{ value: string; name: string; count: number }>>([]);

/** 品类聚合接口不可用时的首批固定品类兜底 */
const FALLBACK_CATEGORIES = [
  { value: 'office', name: '办公', count: 0 },
  { value: 'design', name: '设计', count: 0 },
  { value: 'dev', name: '开发', count: 0 },
  { value: 'ai', name: 'AI', count: 0 },
  { value: 'media', name: '影音', count: 0 },
  { value: 'system', name: '系统工具', count: 0 },
  { value: 'edu', name: '教育', count: 0 },
  { value: 'other', name: '其他', count: 0 },
];

const SORT_LABEL = SOFTWARE_SORT_LABEL;

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));

const visitingId = ref<number | null>(null);
const outlinkError = ref('');

async function loadCategories() {
  try {
    const data = await listCategories();
    categories.value = (data.categories ?? []).map((c) => ({
      value: String(c.id),
      name: c.name,
      count: c.count ?? 0,
    }));
  } catch {
    /* 品类聚合加载失败不阻塞列表，使用固定品类兜底 */
    categories.value = FALLBACK_CATEGORIES;
  }
}

function switchCategory(value: string) {
  activeCategory.value = value;
  page.value = 1;
  load();
}

function applyFilters() {
  page.value = 1;
  load();
}

function goPage(p: number) {
  page.value = p;
  load();
}

async function load() {
  loading.value = true;
  errorMsg.value = '';
  try {
    const data = await listSoftwares({
      category: activeCategory.value,
      keyword: keyword.value,
      sort: sort.value,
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

/**
 * 官网跳转：先申请跳转凭据（短时效 token），再让浏览器访问
 * /api/v1/softwares/:id/outlink/go?token=…，由后端校验后 302 到目标官网，不直接裸链。
 */
async function onVisit(item: SoftwareItem) {
  if (!item.official_url || visitingId.value === item.id) return;
  visitingId.value = item.id;
  outlinkError.value = '';
  try {
    const data = await getOutlink(item.id);
    window.location.href = `/api/v1/softwares/${item.id}/outlink/go?token=${encodeURIComponent(data.token)}`;
  } catch (err) {
    outlinkError.value = `官网跳转失败：${toApiError(err).message}`;
    visitingId.value = null;
  }
}

onMounted(async () => {
  await loadCategories();
  await load();
});
</script>

<style scoped>
.softwares {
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
.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.tab {
  border: 1px solid #d5dbe2;
  background: #fff;
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 13px;
  color: #5a6472;
  cursor: pointer;
  transition: all 0.15s;
}
.tab:hover {
  border-color: #1f4e79;
  color: #1f4e79;
}
.tab-active {
  background: #1f4e79;
  border-color: #1f4e79;
  color: #fff;
}
.tab-count {
  margin-left: 4px;
  font-size: 11px;
  opacity: 0.75;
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
.btn-retry {
  margin-top: 12px;
  border: 1px solid #d5dbe2;
  background: #fff;
  color: #1f4e79;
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
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}
.card-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.card-icon {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  object-fit: contain;
  flex-shrink: 0;
  background: #f0f2f5;
}
.card-title {
  font-weight: 600;
  font-size: 15px;
  color: #16283c;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.badge {
  flex-shrink: 0;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: #eef2f7;
  color: #1f4e79;
}
.card-desc {
  font-size: 13px;
  color: #5a6472;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin-bottom: 8px;
}
.card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.chip {
  font-size: 12px;
  color: #5a6472;
  background: #f0f2f5;
  border-radius: 6px;
  padding: 2px 8px;
}
.card-foot {
  display: flex;
  justify-content: flex-end;
}
.btn-outlink {
  padding: 6px 16px;
}
.state {
  text-align: center;
  padding: 60px 20px;
  color: #8a94a0;
}
.state.error {
  color: #c62828;
}
.outlink-error {
  margin-top: 14px;
  text-align: center;
  color: #c62828;
  font-size: 13px;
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
