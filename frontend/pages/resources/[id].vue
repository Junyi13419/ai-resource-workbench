<template>
  <section class="detail">
    <div class="back">
      <NuxtLink to="/resources" class="back-link">← 返回资源库</NuxtLink>
    </div>

    <div v-if="loading" class="state">加载中…</div>
    <div v-else-if="errorMsg" class="state error">{{ errorMsg }}</div>

    <template v-else-if="resource">
      <div class="detail-head">
        <h2>{{ resource.title }}</h2>
        <div class="head-badges">
          <span v-if="resource.claim_method" class="badge" :class="`badge-${resource.claim_method}`">
            {{ CLAIM_METHOD_LABEL[resource.claim_method] ?? resource.claim_method }}
          </span>
          <span v-if="resource.platform_name" class="chip">{{ resource.platform_name }}</span>
          <span v-if="resource.region" class="chip">{{ REGION_LABEL[resource.region] }}</span>
        </div>
      </div>

      <div class="grid">
        <div class="info-panel">
          <h3>资源信息</h3>
          <dl class="info-list">
            <div v-if="resource.quota_desc" class="info-row">
              <dt>额度说明</dt><dd>{{ resource.quota_desc }}</dd>
            </div>
            <div v-if="resource.frequency_desc" class="info-row">
              <dt>使用频率</dt><dd>{{ resource.frequency_desc }}</dd>
            </div>
            <div v-if="resource.deadline_at" class="info-row">
              <dt>截止时间</dt><dd>{{ formatDate(resource.deadline_at) }}</dd>
            </div>
            <div v-if="resource.risk_level !== null" class="info-row">
              <dt>风险等级</dt><dd>{{ resource.risk_level }}</dd>
            </div>
            <div v-if="resource.risk_note" class="info-row">
              <dt>风险提示</dt><dd>{{ resource.risk_note }}</dd>
            </div>
          </dl>

          <div v-if="resource.tags && resource.tags.length" class="tags">
            <span v-for="t in resource.tags" :key="t" class="tag">{{ t }}</span>
          </div>
        </div>

        <div class="action-panel">
          <div class="action-card">
            <h3>前往平台</h3>
            <p class="action-desc">点击下方按钮将通过工作台安全导流跳转至 {{ resource.platform_name }}。</p>
            <button class="btn btn-primary btn-large" :disabled="redirecting" @click="doRedirect">
              {{ redirecting ? '跳转中…' : '安全导流跳转' }}
            </button>
            <p v-if="redirectError" class="action-error">{{ redirectError }}</p>
            <p v-if="redirecting" class="action-hint">正在签发跳转令牌并离开本站…</p>
          </div>

          <div class="action-card">
            <h3>领取与收藏</h3>
            <template v-if="isLoggedIn">
              <button class="btn btn-claim btn-large" :disabled="claiming" @click="doClaim">
                {{ claiming ? '领取中…' : claimed ? '已领取' : '一键领取' }}
              </button>
              <p v-if="claimMsg" class="action-hint">{{ claimMsg }}</p>
              <div class="fav-row">
                <button class="btn btn-fav" :disabled="favoriting" @click="toggleFavorite">
                  {{ favorited ? '已收藏 · 取消' : '收藏' }}
                </button>
              </div>
            </template>
            <template v-else>
              <p class="action-desc">
                <NuxtLink to="/auth/login" class="inline-link">登录</NuxtLink> 后可一键领取与收藏该资源。
              </p>
            </template>
          </div>

          <div class="action-card meta-card">
            <h3>来源</h3>
            <a :href="resource.source_url" target="_blank" rel="noopener noreferrer" class="source-link">
              {{ resource.source_url }}
            </a>
            <p class="meta-time">首次收录：{{ formatDate(resource.first_seen_at) }}</p>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { apiGet, apiPost, toApiError } from '~/composables/useApi';
import { useConversion } from '~/composables/useConversion';
import { useAuth } from '~/composables/useAuth';
import {
  CLAIM_METHOD_LABEL,
  REGION_LABEL,
  type ResourceItem,
} from '~/types/resource';

const route = useRoute();
const resource = ref<ResourceItem | null>(null);
const loading = ref(true);
const errorMsg = ref('');
const redirecting = ref(false);
const redirectError = ref('');

const { isLoggedIn } = useAuth();
const { claim, addFavorite, removeFavorite } = useConversion();
const claiming = ref(false);
const claimed = ref(false);
const claimMsg = ref('');
const favoriting = ref(false);
const favorited = ref(false);

async function load() {
  loading.value = true;
  errorMsg.value = '';
  try {
    const data = await apiGet<{ resource: ResourceItem }>(`/api/v1/resources/${route.params.id}`);
    resource.value = data.resource;
  } catch (err) {
    errorMsg.value = toApiError(err).message;
    resource.value = null;
  } finally {
    loading.value = false;
  }
}

/**
 * 导流跳转：先向后端申请签名 Token，再让浏览器跳转到
 * /api/v1/redirect/:token，由后端验签 + 额度校验后 302 到目标平台。
 * 跳转走同源相对路径，经 devServer/Nginx 代理到后端。
 */
async function doRedirect() {
  if (!resource.value) return;
  redirecting.value = true;
  redirectError.value = '';
  try {
    const data = await apiPost<{ token: string }>('/api/v1/redirect/tokens', {
      platformId: resource.value.platform_id,
      targetUrl: resource.value.source_url,
    });
    // 浏览器整页跳转，交由后端 302
    window.location.href = `/api/v1/redirect/${data.token}`;
  } catch (err) {
    redirectError.value = toApiError(err).message;
    redirecting.value = false;
  }
}

/** 一键领取（幂等：后端对本人已领取返回 alreadyClaimed） */
async function doClaim() {
  if (!resource.value) return;
  claiming.value = true;
  claimMsg.value = '';
  try {
    const res = await claim(Number(resource.value.id));
    claimed.value = true;
    claimMsg.value = res.alreadyClaimed ? '你之前已领取过该资源' : '领取成功，请前往平台完成领取';
  } catch (err) {
    claimMsg.value = toApiError(err).message;
  } finally {
    claiming.value = false;
  }
}

/** 收藏 / 取消收藏 */
async function toggleFavorite() {
  if (!resource.value) return;
  favoriting.value = true;
  try {
    if (favorited.value) {
      const res = await removeFavorite(Number(resource.value.id));
      favorited.value = !res.removed;
    } else {
      const res = await addFavorite(Number(resource.value.id));
      favorited.value = res.added;
    }
  } catch (err) {
    claimMsg.value = toApiError(err).message;
  } finally {
    favoriting.value = false;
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
.detail-head {
  margin-bottom: 20px;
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
.chip {
  font-size: 12px;
  color: #5a6472;
  background: #f0f2f5;
  border-radius: 6px;
  padding: 3px 10px;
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
.btn-primary {
  background: #f0b429;
  color: #16283c;
  font-weight: 600;
}
.btn-claim {
  background: #1e7e34;
  color: #fff;
  font-weight: 600;
}
.btn-claim:disabled {
  background: #9e9e9e;
}
.btn-fav {
  background: #fff;
  color: #1f4e79;
  border: 1px solid #1f4e79;
  width: 100%;
  padding: 9px;
  font-size: 13px;
}
.fav-row {
  margin-top: 10px;
}
.inline-link {
  color: #1f4e79;
  text-decoration: underline;
}
.btn-large {
  width: 100%;
  padding: 12px;
  font-size: 14px;
}
.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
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
.source-link {
  font-size: 12px;
  color: #1f4e79;
  word-break: break-all;
  text-decoration: none;
}
.source-link:hover {
  text-decoration: underline;
}
.meta-time {
  margin: 10px 0 0;
  font-size: 12px;
  color: #8a94a0;
}
@media (max-width: 768px) {
  .grid {
    grid-template-columns: 1fr;
  }
}
</style>
