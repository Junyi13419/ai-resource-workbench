<template>
  <section class="home">
    <div class="hero">
      <h2>全网AI资源聚合平台社区•神☯机SHENJI</h2>
      <p class="desc">聚合 LLM、生图、语音、3D 等 AI 资源，一站式检索、筛选与导流跳转。</p>
      <div class="hero-actions">
        <NuxtLink to="/resources" class="btn btn-primary">进入资源库</NuxtLink>
      </div>
    </div>

    <div class="stats">
      <div class="stat">
        <div class="stat-num">{{ platforms.length }}</div>
        <div class="stat-label">接入平台</div>
      </div>
      <div class="stat">
        <div class="stat-num">{{ totalResources }}</div>
        <div class="stat-label">已收录资源</div>
      </div>
      <div class="stat">
        <div class="stat-num">{{ tags.length }}</div>
        <div class="stat-label">资源标签</div>
      </div>
    </div>

    <div class="panel">
      <h3>热门标签</h3>
      <div class="tag-cloud">
        <NuxtLink
          v-for="t in tags.slice(0, 20)"
          :key="t.tag"
          :to="`/resources?tag=${encodeURIComponent(t.tag)}`"
          class="tag"
        >
          {{ t.tag }}<span class="tag-count">{{ t.count }}</span>
        </NuxtLink>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { apiGet, toApiError } from '~/composables/useApi';
import type { TagAgg, ResourceListResult } from '~/types/resource';

const platforms = ref<{ id: number; name: string }[]>([]);
const tags = ref<TagAgg[]>([]);
const totalResources = ref(0);

onMounted(async () => {
  try {
    const [p, t, r] = await Promise.all([
      apiGet<{ items: { id: number; name: string }[] }>('/api/v1/platforms'),
      apiGet<{ tags: TagAgg[] }>('/api/v1/resources/tags'),
      apiGet<ResourceListResult>('/api/v1/resources', { page: 1, pageSize: 1 }),
    ]);
    platforms.value = p.items ?? [];
    tags.value = t.tags ?? [];
    totalResources.value = r.total ?? 0;
  } catch (err) {
    const e = toApiError(err);
    console.warn('首页数据加载失败：', e.message);
  }
});
</script>

<style scoped>
.home {
  max-width: 1080px;
  margin: 0 auto;
}
.hero {
  background: linear-gradient(135deg, #16283c 0%, #1f4e79 100%);
  color: #fff;
  border-radius: 16px;
  padding: 40px 32px;
  margin-bottom: 24px;
}
.hero h2 {
  margin: 0 0 12px;
  font-size: 26px;
}
.desc {
  margin: 0 0 20px;
  color: #c8d3de;
  max-width: 640px;
}
.btn {
  display: inline-block;
  border: none;
  border-radius: 10px;
  padding: 10px 22px;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
.btn-primary {
  background: #f0b429;
  color: #16283c;
}
.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  margin-bottom: 24px;
}
.stat {
  background: #f6f8fa;
  border: 1px solid #e8eaed;
  border-radius: 12px;
  padding: 20px;
  text-align: center;
}
.stat-num {
  font-size: 28px;
  font-weight: 700;
  color: #1f4e79;
}
.stat-label {
  margin-top: 4px;
  color: #8a94a0;
  font-size: 13px;
}
.panel {
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 12px;
  padding: 20px;
}
.panel h3 {
  margin: 0 0 14px;
  font-size: 15px;
}
.tag-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  background: #eef2f7;
  border-radius: 999px;
  text-decoration: none;
  color: #1f4e79;
  font-size: 13px;
}
.tag:hover {
  background: #e0e8f0;
}
.tag-count {
  color: #8a94a0;
  font-size: 12px;
}
@media (max-width: 640px) {
  .hero {
    padding: 28px 20px;
  }
  .hero h2 {
    font-size: 20px;
  }
}
</style>
