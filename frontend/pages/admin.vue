<script setup lang="ts">
// 后台管理页（W6）：资源审核 / 平台管理 / 采集任务 / 导流审计
// adminToken 经 localStorage 配置（'wb_admin_token'），请求头 X-Admin-Token 携带
// 注意：admin 接口鉴权用 X-Admin-Token 头（非用户体系的 Authorization Bearer），
// 因此不走 useApi 的 apiGet/apiPost，单独封装 admin 请求。
const ADMIN_TOKEN_KEY = 'wb_admin_token'

/** admin 接口专用请求：携带 X-Admin-Token 头 */
async function adminApiGet<T>(url: string, query?: Record<string, string | number | undefined>): Promise<T> {
  return $fetch<T>(url, {
    method: 'GET',
    params: query,
    headers: { 'X-Admin-Token': token.value },
  })
}

async function adminApiPost<T>(url: string, body: Record<string, unknown> = {}): Promise<T> {
  return $fetch<T>(url, {
    method: 'POST',
    body,
    headers: { 'X-Admin-Token': token.value },
  })
}

function toApiError(err: unknown): { message: string } {
  const e = err as { data?: { message?: string }; message?: string }
  return { message: e?.data?.message ?? e?.message ?? '请求失败' }
}

interface AdminResource {
  id: string
  platform_name: string | null
  title: string
  region: string
  claim_method: string
  status: string
  data_status: string
  deadline_at: string | null
  claim_status: string | null
  updated_at: string
}
interface Platform {
  id: string
  name: string
  kind: string
  enabled: boolean
  base_url: string | null
}
interface CollectTask {
  id: string
  platform_name: string | null
  task_type: string
  status: string
  last_run_at: string | null
  next_run_at: string | null
}
interface RedirectAudit {
  id: string
  token: string
  user_id: string | null
  client_ip: string | null
  target_url: string
  platform_name: string | null
  status: string
  created_at: string
}

const token = ref(import.meta.client ? localStorage.getItem(ADMIN_TOKEN_KEY) || '' : '')
const activeTab = ref<'resources' | 'platforms' | 'tasks' | 'audit'>('resources')
const message = ref('')

const statusLabel: Record<string, string> = {
  pending_review: '待审核', published: '已发布', rejected: '已驳回',
  expired: '已过期', offline: '已下架', archived: '已归档',
}
const claimLabel: Record<string, string> = { free: '免费', points: '积分', code: '兑换码', vip: '会员' }
const regionLabel: Record<string, string> = { domestic: '国内', overseas: '海外' }

// ---------- 资源审核 ----------
const resources = ref<AdminResource[]>([])
const resTotal = ref(0)
const resPage = ref(1)
const resPageSize = 10
const resStatus = ref('pending_review')
const rejectTarget = ref<AdminResource | null>(null)
const rejectReason = ref('')
const loadingRes = ref(false)

async function loadResources() {
  if (!token.value) {
    resources.value = []
    resTotal.value = 0
    return
  }
  loadingRes.value = true
  try {
    const data = await adminApiGet<{ items: AdminResource[]; total: number }>('/api/v1/admin/resources',
      { status: resStatus.value, page: resPage.value, pageSize: resPageSize })
    resources.value = data.items
    resTotal.value = data.total
  } catch (err) {
    message.value = toApiError(err).message
  } finally {
    loadingRes.value = false
  }
}

async function approveRes(r: AdminResource) {
  try {
    const res = await adminApiPost<{ ok: boolean }>(`/api/v1/admin/resources/${r.id}/approve`)
    if (res.ok) {
      message.value = `资源「${r.title}」审核通过`
      await loadResources()
    } else {
      message.value = '审核失败：资源状态不符'
    }
  } catch (err) {
    message.value = toApiError(err).message
  }
}

function openReject(r: AdminResource) {
  rejectTarget.value = r
  rejectReason.value = ''
}

async function confirmReject() {
  if (!rejectTarget.value) return
  try {
    const res = await adminApiPost<{ ok: boolean }>(`/api/v1/admin/resources/${rejectTarget.value.id}/reject`,
      { reason: rejectReason.value })
    if (res.ok) {
      message.value = `资源「${rejectTarget.value.title}」已驳回`
      rejectTarget.value = null
      await loadResources()
    } else {
      message.value = '驳回失败：资源状态不符'
    }
  } catch (err) {
    message.value = toApiError(err).message
  }
}

async function toggleRes(r: AdminResource, action: 'online' | 'offline') {
  try {
    const res = await adminApiPost<{ ok: boolean }>(`/api/v1/admin/resources/${r.id}/${action}`)
    if (res.ok) {
      message.value = action === 'online' ? '资源已上架' : '资源已下架'
      await loadResources()
    } else {
      message.value = '操作失败：资源状态不符'
    }
  } catch (err) {
    message.value = toApiError(err).message
  }
}

// ---------- 平台管理 ----------
const platforms = ref<Platform[]>([])
const loadingPlat = ref(false)

async function loadPlatforms() {
  if (!token.value) return
  loadingPlat.value = true
  try {
    const data = await adminApiGet<{ platforms: Platform[] }>('/api/v1/admin/platforms')
    platforms.value = data.platforms
  } catch (err) {
    message.value = toApiError(err).message
  } finally {
    loadingPlat.value = false
  }
}

async function togglePlatform(p: Platform, enabled: boolean) {
  try {
    const res = await adminApiPost<{ ok: boolean }>(`/api/v1/admin/platforms/${p.id}/${enabled ? 'enable' : 'disable'}`)
    if (res.ok) {
      message.value = `平台「${p.name}」已${enabled ? '启用' : '停用'}`
      await loadPlatforms()
    } else {
      message.value = '平台操作失败'
    }
  } catch (err) {
    message.value = toApiError(err).message
  }
}

// ---------- 采集任务 ----------
const tasks = ref<CollectTask[]>([])
const runningId = ref('')

async function loadTasks() {
  if (!token.value) return
  try {
    const data = await adminApiGet<{ tasks: CollectTask[] }>('/api/v1/admin/collect/tasks', { limit: 50 })
    tasks.value = data.tasks
  } catch (err) {
    message.value = toApiError(err).message
  }
}

async function runTask(t: CollectTask) {
  runningId.value = t.id
  try {
    const res = await adminApiPost<{ summary: unknown }>(`/api/v1/admin/collect/tasks/${t.id}/run`)
    message.value = `任务 ${t.id} 采集完成`
    console.log('采集摘要', res.summary)
  } catch (err) {
    message.value = `采集失败：${toApiError(err).message}`
  } finally {
    runningId.value = ''
    await loadTasks()
  }
}

// ---------- 导流审计 ----------
const audits = ref<RedirectAudit[]>([])

async function loadAudits() {
  if (!token.value) return
  try {
    const data = await adminApiGet<{ items: RedirectAudit[] }>('/api/v1/admin/redirect/audit', { limit: 50 })
    audits.value = data.items
  } catch (err) {
    message.value = toApiError(err).message
  }
}

// ---------- token 与切换 ----------
function saveToken() {
  localStorage.setItem(ADMIN_TOKEN_KEY, token.value)
  message.value = '管理令牌已保存'
  switchTab('resources')
}

function clearToken() {
  token.value = ''
  localStorage.removeItem(ADMIN_TOKEN_KEY)
  resources.value = []
  platforms.value = []
  tasks.value = []
  audits.value = []
  resTotal.value = 0
  message.value = '已清除管理令牌'
}

async function switchTab(tab: typeof activeTab.value) {
  activeTab.value = tab
  if (!token.value) return
  if (tab === 'resources') await loadResources()
  else if (tab === 'platforms') await loadPlatforms()
  else if (tab === 'tasks') await loadTasks()
  else if (tab === 'audit') await loadAudits()
}

onMounted(() => {
  if (token.value) switchTab('resources')
})

const totalPages = computed(() => Math.max(1, Math.ceil(resTotal.value / resPageSize)))
function prevPage() { if (resPage.value > 1) { resPage.value--; loadResources() } }
function nextPage() { if (resPage.value < totalPages.value) { resPage.value++; loadResources() } }

function fmtTime(s: string | null) {
  if (!s) return '—'
  return new Date(s).toLocaleString('zh-CN', { hour12: false })
}
</script>

<template>
  <div class="admin-page">
    <header class="admin-head">
      <h1>后台管理</h1>
      <div class="token-box">
        <input v-model="token" type="password" placeholder="管理令牌（X-Admin-Token）" @keyup.enter="saveToken" />
        <button class="btn" @click="saveToken">保存令牌</button>
        <button v-if="token" class="btn ghost" @click="clearToken">清除</button>
      </div>
    </header>

    <nav class="tabs">
      <button :class="['tab', { active: activeTab === 'resources' }]" @click="switchTab('resources')">资源审核</button>
      <button :class="['tab', { active: activeTab === 'platforms' }]" @click="switchTab('platforms')">平台管理</button>
      <button :class="['tab', { active: activeTab === 'tasks' }]" @click="switchTab('tasks')">采集任务</button>
      <button :class="['tab', { active: activeTab === 'audit' }]" @click="switchTab('audit')">导流审计</button>
    </nav>

    <div v-if="message" class="msg" @click="message = ''">{{ message }}</div>

    <div v-if="!token" class="empty">请先在右上角配置管理令牌（ADMIN_TOKEN）</div>

    <!-- 资源审核 -->
    <template v-else-if="activeTab === 'resources'">
      <div class="toolbar">
        <select v-model="resStatus" @change="resPage = 1; loadResources()">
          <option value="pending_review">待审核</option>
          <option value="published">已发布</option>
          <option value="rejected">已驳回</option>
          <option value="offline">已下架</option>
          <option value="all">全部状态</option>
        </select>
        <span class="muted">共 {{ resTotal }} 条</span>
      </div>
      <table class="data-table">
        <thead>
          <tr>
            <th>资源</th><th>平台</th><th>领取方式</th><th>状态</th><th>更新时间</th><th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loadingRes"><td colspan="6" class="muted center">加载中…</td></tr>
          <tr v-else-if="resources.length === 0"><td colspan="6" class="muted center">暂无数据</td></tr>
          <tr v-for="r in resources" :key="r.id">
            <td class="title-cell">{{ r.title }}</td>
            <td>{{ r.platform_name ?? '—' }}</td>
            <td><span class="chip">{{ claimLabel[r.claim_method] ?? r.claim_method }}</span></td>
            <td><span class="chip" :class="`st-${r.status}`">{{ statusLabel[r.status] ?? r.status }}</span></td>
            <td class="muted">{{ fmtTime(r.updated_at) }}</td>
            <td class="ops">
              <button v-if="r.status === 'pending_review'" class="btn sm ok" @click="approveRes(r)">通过</button>
              <button v-if="r.status === 'pending_review'" class="btn sm danger" @click="openReject(r)">驳回</button>
              <button v-if="r.status === 'published'" class="btn sm" @click="toggleRes(r, 'offline')">下架</button>
              <button v-if="r.status === 'offline' || r.status === 'rejected'" class="btn sm" @click="toggleRes(r, 'online')">上架</button>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="pager">
        <button class="btn sm" :disabled="resPage <= 1" @click="prevPage">上一页</button>
        <span class="muted">第 {{ resPage }} / {{ totalPages }} 页</span>
        <button class="btn sm" :disabled="resPage >= totalPages" @click="nextPage">下一页</button>
      </div>
    </template>

    <!-- 平台管理 -->
    <template v-else-if="activeTab === 'platforms'">
      <table class="data-table">
        <thead>
          <tr><th>平台</th><th>类型</th><th>地址</th><th>状态</th><th>操作</th></tr>
        </thead>
        <tbody>
          <tr v-if="loadingPlat"><td colspan="5" class="muted center">加载中…</td></tr>
          <tr v-for="p in platforms" :key="p.id">
            <td>{{ p.name }}</td>
            <td><span class="chip">{{ p.kind }}</span></td>
            <td class="muted ellipsis">{{ p.base_url ?? '—' }}</td>
            <td><span class="chip" :class="p.enabled ? 'st-published' : 'st-offline'">{{ p.enabled ? '启用' : '停用' }}</span></td>
            <td class="ops">
              <button v-if="p.enabled" class="btn sm danger" @click="togglePlatform(p, false)">停用</button>
              <button v-else class="btn sm ok" @click="togglePlatform(p, true)">启用</button>
            </td>
          </tr>
        </tbody>
      </table>
    </template>

    <!-- 采集任务 -->
    <template v-else-if="activeTab === 'tasks'">
      <table class="data-table">
        <thead>
          <tr><th>任务</th><th>平台</th><th>类型</th><th>状态</th><th>上次运行</th><th>操作</th></tr>
        </thead>
        <tbody>
          <tr v-if="tasks.length === 0"><td colspan="6" class="muted center">暂无采集任务</td></tr>
          <tr v-for="t in tasks" :key="t.id">
            <td>#{{ t.id }}</td>
            <td>{{ t.platform_name ?? '—' }}</td>
            <td><span class="chip">{{ t.task_type }}</span></td>
            <td><span class="chip" :class="`st-${t.status}`">{{ t.status }}</span></td>
            <td class="muted">{{ fmtTime(t.last_run_at) }}</td>
            <td class="ops">
              <button class="btn sm" :disabled="runningId === t.id" @click="runTask(t)">
                {{ runningId === t.id ? '执行中…' : '立即采集' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </template>

    <!-- 导流审计 -->
    <template v-else-if="activeTab === 'audit'">
      <table class="data-table">
        <thead>
          <tr><th>时间</th><th>平台</th><th>目标地址</th><th>用户</th><th>IP</th><th>状态</th></tr>
        </thead>
        <tbody>
          <tr v-if="audits.length === 0"><td colspan="6" class="muted center">暂无审计记录</td></tr>
          <tr v-for="a in audits" :key="a.id">
            <td class="muted">{{ fmtTime(a.created_at) }}</td>
            <td>{{ a.platform_name ?? '—' }}</td>
            <td class="ellipsis" :title="a.target_url">{{ a.target_url }}</td>
            <td>{{ a.user_id ?? '—' }}</td>
            <td class="muted">{{ a.client_ip ?? '—' }}</td>
            <td><span class="chip" :class="a.status === 'success' ? 'st-published' : 'st-rejected'">{{ a.status }}</span></td>
          </tr>
        </tbody>
      </table>
    </template>
  </div>
</template>

<style scoped>
.admin-page { max-width: 1100px; margin: 0 auto; padding: 24px 20px; }
.admin-head { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
.admin-head h1 { font-size: 24px; margin: 0; }
.token-box { display: flex; gap: 8px; }
.token-box input {
  width: 260px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 8px;
  background: var(--surface); color: var(--text);
}
.tabs { display: flex; gap: 8px; margin: 20px 0 16px; flex-wrap: wrap; }
.tab {
  padding: 8px 18px; border: 1px solid var(--border); border-radius: 8px;
  background: var(--surface); color: var(--text-sub); cursor: pointer;
}
.tab.active { background: var(--accent); color: #fff; border-color: var(--accent); }
.msg {
  padding: 10px 14px; margin-bottom: 14px; border-radius: 8px;
  background: rgba(54, 211, 153, 0.12); border: 1px solid rgba(54, 211, 153, 0.4);
  color: #36d399; cursor: pointer;
}
.empty { padding: 60px 0; text-align: center; color: var(--text-sub); }
.toolbar { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
.toolbar select {
  padding: 8px 12px; border: 1px solid var(--border); border-radius: 8px;
  background: var(--surface); color: var(--text);
}
.data-table { width: 100%; border-collapse: collapse; background: var(--surface); border-radius: 10px; overflow: hidden; }
.data-table th, .data-table td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--border); font-size: 14px; }
.data-table th { background: var(--surface-2); color: var(--text-sub); font-weight: 600; }
.data-table tr:last-child td { border-bottom: none; }
.title-cell { max-width: 280px; }
.ellipsis { max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.center { text-align: center; }
.muted { color: var(--text-sub); }
.ops { display: flex; gap: 6px; flex-wrap: wrap; }
.chip {
  display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 12px;
  background: var(--surface-2); color: var(--text-sub);
}
.st-published { background: rgba(54, 211, 153, 0.15); color: #36d399; }
.st-pending_review { background: rgba(246, 173, 85, 0.15); color: #f6ad55; }
.st-rejected { background: rgba(239, 68, 68, 0.15); color: #ef4444; }
.st-offline { background: rgba(127, 163, 214, 0.15); color: var(--text-sub); }
.btn {
  padding: 8px 16px; border: 1px solid var(--border); border-radius: 8px;
  background: var(--accent); color: #fff; cursor: pointer;
}
.btn.sm { padding: 5px 12px; font-size: 13px; }
.btn.ghost { background: var(--surface); color: var(--text-sub); }
.btn.ok { background: #36d399; border-color: #36d399; }
.btn.danger { background: #ef4444; border-color: #ef4444; }
.btn:disabled { opacity: 0.6; cursor: not-allowed; }
.pager { display: flex; align-items: center; justify-content: center; gap: 16px; margin-top: 14px; }
</style>
