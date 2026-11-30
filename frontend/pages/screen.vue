<script setup lang="ts">
// 大屏页（W6）：1920×1080 定尺缩放，自绘 SVG 图表，自动轮询刷新
interface TrendPoint { date: string; resources: number; redirects: number; claims: number }
interface PlatformDist { platform: string; kind: string; count: number }
interface ClaimMethodDist { claim_method: string; count: number }
interface TagDist { tag: string; count: number }
interface ScreenStats {
  summary: {
    resourceTotal: number; resourcePublished: number; resourcePending: number
    platformTotal: number; platformEnabled: number
    claimCount: number; favoriteCount: number; subscriptionCount: number; redirectCount: number
  }
  trend: TrendPoint[]
  platforms: PlatformDist[]
  claimMethods: ClaimMethodDist[]
  tags: TagDist[]
}

const stats = ref<ScreenStats | null>(null)
const loading = ref(true)
const errorMsg = ref('')
const updatedAt = ref('')

const COLORS = {
  bg: '#0a1628', panel: 'rgba(20,40,70,0.65)', border: 'rgba(64,120,200,0.35)',
  text: '#cfe3ff', sub: '#7fa3d6', accent: '#4da3ff', green: '#36d399', orange: '#f6ad55', purple: '#a78bfa',
}

const claimLabel: Record<string, string> = { free: '免费', points: '积分', code: '兑换码', vip: '会员' }
const kindLabel: Record<string, string> = { llm_token: 'LLM', image: '生图', voice: '语音', '3d': '3D' }

async function load() {
  try {
    const data = await apiGet<ScreenStats>('/api/v1/screen/stats', { days: 7 })
    stats.value = data
    errorMsg.value = ''
    updatedAt.value = new Date().toLocaleTimeString('zh-CN')
  } catch (err) {
    errorMsg.value = toApiError(err).message
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await load()
  // 30s 轮询刷新
  setInterval(load, 30000)
})

// ---------- SVG 图表 ----------
// 趋势折线图（资源/导流/领取 三序列）
function buildTrend(points: TrendPoint[]) {
  const W = 560, H = 220, P = 36
  if (points.length === 0) return { svg: '', legend: [] as string[] }
  const keys: Array<[keyof TrendPoint, string, string]> = [
    ['resources', '新增资源', COLORS.accent],
    ['redirects', '导流次数', COLORS.orange],
    ['claims', '领取数', COLORS.green],
  ]
  const max = Math.max(1, ...points.flatMap((p) => keys.map(([k]) => Number(p[k]))))
  const stepX = points.length > 1 ? (W - 2 * P) / (points.length - 1) : 0
  const toX = (i: number) => P + i * stepX
  const toY = (v: number) => H - P - (v / max) * (H - 2 * P)

  const grid = [0, 0.25, 0.5, 0.75, 1].map((r) => {
    const y = P + r * (H - 2 * P)
    return `<line x1="${P}" y1="${y}" x2="${W - P}" y2="${y}" stroke="${COLORS.border}" stroke-width="1" stroke-dasharray="3 4"/>`
  }).join('')

  const paths = keys.map(([k, , color]) => {
    const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i)},${toY(Number(p[k]))}`).join(' ')
    const dots = points.map((p, i) => `<circle cx="${toX(i)}" cy="${toY(Number(p[k]))}" r="2.5" fill="${color}"/>`).join('')
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="2"/>${dots}`
  }).join('')

  const xLabels = points.map((p, i) => {
    if (points.length > 8 && i % 2 !== 0) return ''
    return `<text x="${toX(i)}" y="${H - 12}" fill="${COLORS.sub}" font-size="11" text-anchor="middle">${p.date.slice(5)}</text>`
  }).join('')

  const svg = `<svg viewBox="0 0 ${W} ${H}" class="chart">${grid}${paths}${xLabels}</svg>`
  return { svg, legend: keys.map(([, label, color]) => `<span class="lg"><i style="background:${color}"></i>${label}</span>`).join('') }
}

// 平台分布横向条形图
function buildPlatforms(list: PlatformDist[]) {
  const top = [...list].sort((a, b) => b.count - a.count).slice(0, 8)
  if (top.length === 0) return { svg: '', legend: '' }
  const max = Math.max(1, ...top.map((p) => p.count))
  const items = top.map((p, i) => {
    const w = 200
    const barW = (p.count / max) * w
    const color = [COLORS.accent, COLORS.green, COLORS.orange, COLORS.purple][i % 4]
    return `<g>
      <text x="0" y="${16 + i * 30}" fill="${COLORS.text}" font-size="12">${p.platform}<tspan fill="${COLORS.sub}">（${kindLabel[p.kind] ?? p.kind}）</tspan></text>
      <rect x="130" y="${8 + i * 30}" width="${w}" height="14" rx="3" fill="rgba(255,255,255,0.06)"/>
      <rect x="130" y="${8 + i * 30}" width="${barW}" height="14" rx="3" fill="${color}"/>
      <text x="${136 + barW}" y="${20 + i * 30}" fill="${COLORS.sub}" font-size="11">${p.count}</text>
    </g>`
  }).join('')
  return { svg: `<svg viewBox="0 0 380 ${top.length * 30 + 10}" class="chart">${items}</svg>`, legend: '' }
}

// 领取方式分布环形图
function buildClaimMethods(list: ClaimMethodDist[]) {
  const total = list.reduce((s, p) => s + p.count, 0)
  if (total === 0) return { svg: '', legend: '' }
  const palette = [COLORS.accent, COLORS.green, COLORS.orange, COLORS.purple]
  let acc = 0
  const cx = 80, cy = 80, r = 56, ir = 34
  const slices = list.map((p, i) => {
    const start = (acc / total) * Math.PI * 2 - Math.PI / 2
    acc += p.count
    const end = (acc / total) * Math.PI * 2 - Math.PI / 2
    const large = end - start > Math.PI ? 1 : 0
    const x1 = cx + r * Math.cos(start), y1 = cy + r * Math.sin(start)
    const x2 = cx + r * Math.cos(end), y2 = cy + r * Math.sin(end)
    const x3 = cx + ir * Math.cos(end), y3 = cy + ir * Math.sin(end)
    const x4 = cx + ir * Math.cos(start), y4 = cy + ir * Math.sin(start)
    const d = `M${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} L${x3},${y3} A${ir},${ir} 0 ${large} 0 ${x4},${y4} Z`
    return `<path d="${d}" fill="${palette[i % palette.length]}"/>`
  }).join('')
  const legend = list.map((p, i) => `<span class="lg"><i style="background:${palette[i % palette.length]}"></i>${claimLabel[p.claim_method] ?? p.claim_method} ${p.count}</span>`).join('')
  return { svg: `<svg viewBox="0 0 160 160" class="chart">${slices}<text x="80" y="84" fill="${COLORS.text}" font-size="20" text-anchor="middle" font-weight="700">${total}</text><text x="80" y="102" fill="${COLORS.sub}" font-size="11" text-anchor="middle">资源总数</text></svg>`, legend }
}

// 标签云（字号随频次）
function buildTags(tags: TagDist[]) {
  if (tags.length === 0) return ''
  const max = Math.max(1, ...tags.map((t) => t.count))
  const palette = [COLORS.accent, COLORS.green, COLORS.orange, COLORS.purple]
  const items = tags.slice(0, 14).map((t, i) => {
    const size = 13 + (t.count / max) * 12
    const color = palette[i % palette.length]
    return `<text x="${(i % 5) * 150}" y="${Math.floor(i / 5) * 42 + 24}" fill="${color}" font-size="${size}" font-weight="600">${t.tag}<tspan fill="${COLORS.sub}" font-size="11"> ${t.count}</tspan></text>`
  }).join('')
  return `<svg viewBox="0 0 700 110" class="chart">${items}</svg>`
}

const trendChart = computed(() => buildTrend(stats.value?.trend ?? []))
const platformChart = computed(() => buildPlatforms(stats.value?.platforms ?? []))
const claimChart = computed(() => buildClaimMethods(stats.value?.claimMethods ?? []))
const tagChart = computed(() => buildTags(stats.value?.tags ?? []))

const cards = computed(() => {
  const s = stats.value?.summary
  return s ? [
    { label: '资源总量', value: s.resourceTotal, sub: `已发布 ${s.resourcePublished} · 待审 ${s.resourcePending}`, color: COLORS.accent },
    { label: '平台', value: `${s.platformEnabled}/${s.platformTotal}`, sub: '启用/总数', color: COLORS.green },
    { label: '领取', value: s.claimCount, sub: `收藏 ${s.favoriteCount} · 订阅 ${s.subscriptionCount}`, color: COLORS.orange },
    { label: '导流', value: s.redirectCount, sub: '累计跳转次数', color: COLORS.purple },
  ] : []
})
</script>

<template>
  <div class="screen-wrap">
    <div class="screen-stage" :style="{ width: '1920px', height: '1080px' }">
      <header class="screen-head">
        <h1>全网AI资源聚合平台社区•神☯机SHENJI · 数据大屏</h1>
        <span class="head-time">{{ updatedAt || '—' }}</span>
      </header>

      <div v-if="loading && !stats" class="screen-loading">加载中…</div>
      <div v-else-if="errorMsg" class="screen-loading error">数据加载失败：{{ errorMsg }}</div>

      <template v-else-if="stats">
        <!-- 核心指标卡片 -->
        <section class="kpi-row">
          <div v-for="c in cards" :key="c.label" class="kpi-card" :style="{ borderColor: c.color }">
            <div class="kpi-value" :style="{ color: c.color }">{{ c.value }}</div>
            <div class="kpi-label">{{ c.label }}</div>
            <div class="kpi-sub">{{ c.sub }}</div>
          </div>
        </section>

        <!-- 图表区 -->
        <section class="grid">
          <div class="panel wide">
            <div class="panel-title">近 7 天趋势</div>
            <div v-html="trendChart.svg"></div>
            <div class="legend" v-html="trendChart.legend"></div>
          </div>
          <div class="panel">
            <div class="panel-title">平台资源分布</div>
            <div v-html="platformChart.svg"></div>
          </div>
          <div class="panel">
            <div class="panel-title">领取方式分布</div>
            <div v-html="claimChart.svg"></div>
            <div class="legend" v-html="claimChart.legend"></div>
          </div>
          <div class="panel wide">
            <div class="panel-title">热门标签</div>
            <div v-html="tagChart"></div>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.screen-wrap {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background: radial-gradient(circle at 50% 0%, #12284a 0%, #08111f 70%);
  display: flex;
  align-items: center;
  justify-content: center;
}
/* 1920×1080 定尺缩放：按视口等比缩放 */
.screen-stage {
  transform-origin: center center;
  transform: scale(min(calc(100vw / 1920), calc(100vh / 1080)));
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 28px 40px;
  box-sizing: border-box;
}
.screen-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid rgba(64, 120, 200, 0.35);
  padding-bottom: 12px;
}
.screen-head h1 {
  font-size: 30px;
  font-weight: 700;
  letter-spacing: 2px;
  color: #eaf3ff;
  margin: 0;
}
.head-time { color: #7fa3d6; font-size: 16px; }
.screen-loading {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #7fa3d6;
  font-size: 22px;
}
.screen-loading.error { color: #f6ad55; }
.kpi-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 18px;
}
.kpi-card {
  background: rgba(20, 40, 70, 0.65);
  border: 1px solid;
  border-radius: 10px;
  padding: 18px 24px;
}
.kpi-value { font-size: 42px; font-weight: 800; line-height: 1.1; }
.kpi-label { font-size: 16px; color: #cfe3ff; margin-top: 4px; }
.kpi-sub { font-size: 13px; color: #7fa3d6; margin-top: 6px; }
.grid {
  flex: 1;
  display: grid;
  grid-template-columns: 2fr 1fr;
  grid-template-rows: 1fr 0.62fr;
  gap: 18px;
  min-height: 0;
}
.panel {
  background: rgba(20, 40, 70, 0.55);
  border: 1px solid rgba(64, 120, 200, 0.35);
  border-radius: 10px;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.panel.wide { grid-column: span 1; }
.panel:narrow { grid-column: span 1; }
.panel-title {
  font-size: 16px;
  color: #cfe3ff;
  font-weight: 600;
  margin-bottom: 10px;
}
.panel :deep(.chart) { width: 100%; height: auto; flex: 1; min-height: 0; }
.legend { display: flex; gap: 16px; justify-content: center; margin-top: 6px; flex-wrap: wrap; }
.legend :deep(.lg) { display: inline-flex; align-items: center; gap: 5px; color: #7fa3d6; font-size: 12px; }
.legend :deep(i) { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
</style>
