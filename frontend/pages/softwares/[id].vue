<template>
  <section class="detail">
    <div class="back">
      <NuxtLink to="/softwares" class="back-link">← 返回软件大全</NuxtLink>
    </div>

    <div v-if="loading" class="state">加载中…</div>
    <div v-else-if="errorMsg" class="state error">
      <p>{{ errorMsg }}</p>
      <button class="btn btn-retry" @click="load">重试</button>
    </div>

    <template v-else-if="software">
      <div class="detail-head">
        <div class="title-row">
          <img v-if="software.icon_url" :src="software.icon_url" :alt="software.name" class="detail-icon" />
          <h2>{{ software.name }}</h2>
        </div>
        <div class="head-badges">
          <span class="badge badge-category">{{ software.category_name || software.category }}</span>
          <span v-if="software.license" class="badge badge-license">
            {{ LICENSE_LABEL[software.license] ?? software.license }}
          </span>
        </div>
      </div>

      <div class="grid">
        <div class="info-panel">
          <h3>软件信息</h3>
          <p class="desc">{{ software.description }}</p>
          <dl class="info-list">
            <div v-if="software.platforms && software.platforms.length" class="info-row">
              <dt>运行平台</dt>
              <dd class="platforms">
                <span v-for="p in software.platforms" :key="p" class="chip">{{ p }}</span>
              </dd>
            </div>
            <div v-if="software.license" class="info-row">
              <dt>授权</dt><dd>{{ LICENSE_LABEL[software.license] ?? software.license }}</dd>
            </div>
            <div v-if="software.price_desc" class="info-row">
              <dt>价格</dt><dd>{{ software.price_desc }}</dd>
            </div>
            <div v-if="software.official_url" class="info-row">
              <dt>官网</dt>
              <dd>
                <button class="source-link" type="button" @click="onVisit">
                  {{ software.official_url }}
                </button>
              </dd>
            </div>
            <div class="info-row">
              <dt>收录时间</dt><dd>{{ formatDate(software.created_at) }}</dd>
            </div>
          </dl>

          <div v-if="software.tags && software.tags.length" class="tags">
            <span v-for="t in software.tags" :key="t" class="tag">{{ t }}</span>
          </div>
        </div>

        <div class="action-panel">
          <div class="action-card">
            <h3>访问官网</h3>
            <p class="action-desc">
              点击下方按钮将通过工作台安全导流跳转至软件官网（经跳转凭据校验，不直接裸链）。
            </p>
            <button
              v-if="software.official_url"
              class="btn btn-primary btn-large"
              :disabled="redirecting"
              @click="onVisit"
            >
              {{ redirecting ? '跳转中…' : '访问官网' }}
            </button>
            <p v-else class="action-desc">该软件暂无官网地址。</p>
            <p v-if="redirectError" class="action-error">{{ redirectError }}</p>
            <p v-if="redirecting" class="action-hint">正在签发跳转凭据并离开本站…</p>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useSoftwareApi } from '~/composables/useSoftwareApi';
import { LICENSE_LABEL, type SoftwareItem } from '~/types/software';

const route = useRoute();
const { getSoftware, getOutlink, toApiError } = useSoftwareApi();

const software = ref<SoftwareItem | null>(null);
const loading = ref(true);
const errorMsg = ref('');
const redirecting = ref(false);
const redirectError = ref('');

async function load() {
  loading.value = true;
  errorMsg.value = '';
  try {
    const data = await getSoftware(String(route.params.id));
    software.value = data.software;
  } catch (err) {
    errorMsg.value = toApiError(err).message;
    software.value = null;
  } finally {
    loading.value = false;
  }
}

/**
 * 官网跳转：先申请跳转凭据（短时效 token），再让浏览器访问
 * /api/v1/softwares/:id/outlink/go?token=…，由后端白名单校验后 302 到目标官网。
 */
async function onVisit() {
  if (!software.value?.official_url || redirecting.value) return;
  redirecting.value = true;
  redirectError.value = '';
  try {
    const data = await getOutlink(software.value.id);
    window.location.href = `/api/v1/softwares/${software.value.id}/outlink/go?token=${encodeURIComponent(data.token)}`;
  } catch (err) {
    redirectError.value = toApiError(err).message;
    redirecting.value = false;
  }
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-CN');
}

onMounted(load);
watch(() => route.params.id, load);
</script>

<style scoped>
.detail {
  max-width: 1080px;
  margin: 0 auto;
}
.back {
  margin-bottom: 16px;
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
.btn-retry {
  margin-top: 12px;
  border: 1px solid #d5dbe2;
  background: #fff;
  color: #1f4e79;
  border-radius: 8px;
  padding: 8px 16px;
  font-size: 13px;
  cursor: pointer;
}
.detail-head {
  margin-bottom: 20px;
}
.title-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.detail-icon {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  object-fit: contain;
  background: #f0f2f5;
  flex-shrink: 0;
}
.detail-head h2 {
  margin: 0 0 12px;
}
.head-badges {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.badge {
  padding: 3px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}
.badge-category {
  background: #eef2f7;
  color: #1f4e79;
}
.badge-license {
  background: #e8f0fe;
  color: #1967d2;
}
.grid {
  display: grid;
  grid-template-columns: 1fr 320px;
  gap: 20px;
  align-items: start;
}
.info-panel,
.action-card {
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 12px;
  padding: 20px;
}
.info-panel h3,
.action-card h3 {
  margin: 0 0 14px;
  font-size: 15px;
}
.desc {
  margin: 0 0 14px;
  font-size: 13px;
  color: #5a6472;
  line-height: 1.6;
}
.info-list {
  margin: 0;
}
.info-row {
  display: grid;
  grid-template-columns: 96px 1fr;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid #f0f2f5;
}
.info-row:last-child {
  border-bottom: none;
}
.info-row dt {
  color: #8a94a0;
  font-size: 13px;
}
.info-row dd {
  margin: 0;
  font-size: 13px;
  color: #16283c;
}
.platforms {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.chip {
  font-size: 12px;
  color: #5a6472;
  background: #f0f2f5;
  border-radius: 6px;
  padding: 2px 8px;
}
.source-link {
  padding: 0;
  border: none;
  background: transparent;
  font: inherit;
  font-size: 12px;
  color: #1f4e79;
  word-break: break-all;
  text-align: left;
  cursor: pointer;
}
.source-link:hover {
  text-decoration: underline;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 14px;
}
.tag {
  font-size: 12px;
  color: #1f4e79;
  background: #eef2f7;
  border-radius: 6px;
  padding: 3px 10px;
}
.action-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.action-desc {
  margin: 0 0 14px;
  font-size: 13px;
  color: #5a6472;
  line-height: 1.5;
}
.btn {
  border: none;
  border-radius: 8px;
  cursor: pointer;
}
.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.btn-primary {
  background: #f0b429;
  color: #16283c;
  font-weight: 600;
}
.btn-large {
  width: 100%;
  padding: 12px;
  font-size: 14px;
}
.action-error {
  margin: 12px 0 0;
  color: #c62828;
  font-size: 12px;
}
.action-hint {
  margin: 10px 0 0;
  color: #8a94a0;
  font-size: 12px;
}
@media (max-width: 768px) {
  .grid {
    grid-template-columns: 1fr;
  }
}
</style>
