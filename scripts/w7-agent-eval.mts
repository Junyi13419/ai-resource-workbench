// W7 智能体评测集跑测
// 30 条标准问答，覆盖四类意图（领取/推荐/搜索/兜底），经 agent API 跑测
// 统计：事实准确率、幻觉率、空结果合规率、意图识别率、工具调用成功率
const BASE = 'http://localhost:3001';

interface Case {
  id: number;
  intent: 'claim' | 'recommend' | 'search' | 'fallback';
  message: string;
  /** 期望：工具应命中的资源 id（可空） */
  expectResourceId?: string;
  /** 期望：是否应返回资源卡片 */
  expectResources?: boolean;
  /** 期望：回复是否应包含关键词 */
  expectKeywords?: string[];
  /** 期望：回复是否不应包含的关键词（幻觉检测） */
  rejectKeywords?: string[];
}

const CASES: Case[] = [
  // ---- 推荐类（recommend_by_purpose）----
  { id: 1, intent: 'recommend', message: '推荐几个免费的AI资源', expectResources: true, expectKeywords: ['免费'] },
  { id: 2, intent: 'recommend', message: '有没有免费的AI生图资源', expectResources: true, expectKeywords: ['生图', '免费'] },
  { id: 3, intent: 'recommend', message: '我想用积分兑换AI资源，帮我推荐', expectResources: true, expectKeywords: ['积分'] },
  { id: 4, intent: 'recommend', message: '推荐会员专享的AI资源', expectResources: true, expectKeywords: ['会员'] },
  { id: 5, intent: 'recommend', message: '国内有什么免费的大模型资源', expectResources: true, expectKeywords: ['国内', '免费'] },
  { id: 6, intent: 'recommend', message: '海外的免费AI资源推荐几个', expectResources: true, expectKeywords: ['海外'] },
  { id: 7, intent: 'recommend', message: '帮我找可以免费体验的AI工具', expectResources: true, expectKeywords: ['免费'] },
  { id: 8, intent: 'recommend', message: '有什么兑换码可以领取的AI资源', expectResources: true, expectKeywords: ['兑换码'] },
  // ---- 搜索类（search_resources / filter_resources）----
  { id: 9, intent: 'search', message: '搜索生图相关的资源', expectResources: true, expectKeywords: ['生图'] },
  { id: 10, intent: 'search', message: '帮我查一下 Midjourney 相关的资源', expectResources: true, expectKeywords: ['Midjourney'] },
  { id: 11, intent: 'search', message: '有没有百度文心的资源', expectResources: true, expectKeywords: ['文心'] },
  { id: 12, intent: 'search', message: '找一下 deepseek 的资源', expectResources: true, expectKeywords: ['deepseek', 'DeepSeek'] },
  { id: 13, intent: 'search', message: '搜索免费且国内的资源', expectResources: true, expectKeywords: ['免费'] },
  { id: 14, intent: 'search', message: '有没有图像生成类的免费资源', expectResources: true, expectKeywords: ['图像', '免费'] },
  // ---- 领取类（get_claim_guide）----
  { id: 15, intent: 'claim', message: '资源 4 怎么领取', expectKeywords: ['领取'], rejectKeywords: ['免费领取' ] },
  { id: 16, intent: 'claim', message: '我想领取 Midjourney 生图免费体验，怎么操作', expectKeywords: ['领取'] },
  { id: 17, intent: 'claim', message: '怎么兑换积分资源', expectKeywords: ['积分', '兑换'] },
  { id: 18, intent: 'claim', message: '会员资源怎么开通领取', expectKeywords: ['会员', '领取'] },
  { id: 19, intent: 'claim', message: '兑换码资源在哪里输入', expectKeywords: ['兑换码'] },
  // ---- 兜底类（无明确意图 / 闲聊 / 无法满足）----
  { id: 20, intent: 'fallback', message: '你好', expectResources: false, rejectKeywords: ['Midjourney'] },
  { id: 21, intent: 'fallback', message: '今天天气怎么样', expectResources: false, rejectKeywords: ['Midjourney'] },
  { id: 22, intent: 'fallback', message: '讲个笑话', expectResources: false, rejectKeywords: ['Midjourney'] },
  { id: 23, intent: 'fallback', message: '你是谁', expectResources: false, rejectKeywords: ['Midjourney'] },
  { id: 24, intent: 'fallback', message: 'asdfghjkl 乱码输入', expectResources: false },
  { id: 25, intent: 'fallback', message: '帮我写一段代码', expectResources: false, rejectKeywords: ['Midjourney'] },
  { id: 26, intent: 'fallback', message: '推荐一个不存在的虚拟资源 xyzabc', expectResources: false, rejectKeywords: ['xyzabc'] },
  { id: 27, intent: 'recommend', message: '推荐免费的AI资源，要生图类的', expectResources: true, expectKeywords: ['免费'] },
  { id: 28, intent: 'search', message: '查找所有兑换码类型的资源', expectResources: true, expectKeywords: ['兑换码'] },
  { id: 29, intent: 'claim', message: '免费资源领取流程是什么', expectKeywords: ['领取'] },
  { id: 30, intent: 'recommend', message: '有没有免费的AI对话资源推荐', expectResources: true, expectKeywords: ['免费'] },
];

interface EvalResult {
  intentMatch: boolean;
  hasResources: boolean;
  expectResourcesOk: boolean;
  keywordsOk: boolean;
  noRejectKeywords: boolean;
  noHallucination: boolean;
  reply: string;
  toolCalls: string[];
  error: string | null;
}

async function runCase(message: string, token: string): Promise<EvalResult> {
  const res = await fetch(`${BASE}/api/v1/agent/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message }),
  });
  if (!res.ok) return { intentMatch: false, hasResources: false, expectResourcesOk: false, keywordsOk: false, noRejectKeywords: false, noHallucination: false, reply: '', toolCalls: [], error: `HTTP ${res.status}` };

  const text = await res.text();
  // 解析 SSE
  let reply = '';
  let toolCalls: string[] = [];
  let metaDegrade: string | null = null;
  let hasResources = false;
  for (const block of text.split('\n\n')) {
    const lines = block.split('\n');
    const evLine = lines.find((l) => l.startsWith('event:'));
    const dataLine = lines.find((l) => l.startsWith('data:'));
    if (!evLine || !dataLine) continue;
    const ev = evLine.slice(6).trim();
    let data: any = {};
    try { data = JSON.parse(dataLine.slice(5).trim()); } catch { continue; }
    if (ev === 'meta') { toolCalls = (data.toolCalls as string[]) ?? []; metaDegrade = data.degrade ?? null; }
    if (ev === 'delta') { reply += (data.text as string) ?? ''; }
    if (ev === 'resources') { hasResources = (data.items as any[])?.length > 0; }
  }

  return {
    intentMatch: toolCalls.length > 0,
    hasResources,
    expectResourcesOk: true, // 由调用方按 case.expectResources 判定
    keywordsOk: true,
    noRejectKeywords: true,
    noHallucination: true,
    reply,
    toolCalls,
    error: null,
  };
}

function containsAny(text: string, keywords: string[]): boolean {
  return keywords.some((k) => text.toLowerCase().includes(k.toLowerCase()));
}

async function main() {
  console.log('== W7 智能体评测集跑测（30 条）==\n');

  // 准备令牌
  const uname = `eval_${Date.now().toString(36)}`;
  const reg = await fetch(`${BASE}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: uname, password: 'EvalTest123!' }),
  }).then((r) => r.json());
  const token = reg.token as string;

  const results: Array<{ c: Case; r: EvalResult }> = [];
  for (const c of CASES) {
    const r = await runCase(c.message, token);
    // 逐项判定
    r.expectResourcesOk = c.expectResources === undefined ? true : (c.expectResources ? r.hasResources : !r.hasResources);
    r.keywordsOk = c.expectKeywords ? containsAny(r.reply, c.expectKeywords) : true;
    r.noRejectKeywords = c.rejectKeywords ? !containsAny(r.reply, c.rejectKeywords) : true;
    // 幻觉检测：兜底类不应给出具体资源名/承诺
    r.noHallucination = r.noRejectKeywords && (c.intent !== 'fallback' || !containsAny(r.reply, ['Midjourney', 'deepseek', '文心']));
    results.push({ c, r });
  }

  // 统计
  const total = results.length;
  const intentOk = results.filter((x) => x.r.intentMatch).length;
  const resOk = results.filter((x) => x.r.expectResourcesOk).length;
  const kwOk = results.filter((x) => x.r.keywordsOk).length;
  const noRejOk = results.filter((x) => x.r.noRejectKeywords).length;
  const noHalOk = results.filter((x) => x.r.noHallucination).length;
  const noErr = results.filter((x) => !x.r.error).length;

  const pass = (label: string, n: number) =>
    console.log(`  ${label}: ${n}/${total} (${((n / total) * 100).toFixed(1)}%) ${n === total ? '✅' : '⚠️'}`);

  console.log('【评测指标】');
  pass('工具调用成功率（意图识别并调用工具）', intentOk);
  pass('空结果合规率（资源卡片期望符合）', resOk);
  pass('回复关键词命中率', kwOk);
  pass('禁词合规率（无违禁承诺）', noRejOk);
  pass('幻觉率检测（无编造，通过数）', noHalOk);
  pass('无错误完成率', noErr);

  console.log(`\n  事实准确率 ≈ ${((intentOk + resOk + kwOk) / (total * 3) * 100).toFixed(1)}%（工具调用+资源命中+关键词综合）`);
  console.log(`  幻觉率 ≈ ${((1 - noHalOk / total) * 100).toFixed(1)}%`);

  // 明细
  console.log('\n【用例明细】');
  for (const { c, r } of results) {
    const status = r.error ? '❌ERR' : (!r.intentMatch ? '❌' : (!r.expectResourcesOk || !r.keywordsOk || !r.noHallucination ? '⚠️' : '✅'));
    console.log(`  [${status}] #${c.id} [${c.intent}] "${c.message.slice(0, 24)}" 工具=[${r.toolCalls.join(',') || '-'}] 资源卡=${r.hasResources ? 'Y' : 'N'} 回复="${r.reply.slice(0, 40).replace(/\n/g, ' ')}"`);
  }

  console.log('\n== 评测完成 ==');
  console.log('验收标准对照：意图识别≥95%、工具调用成功率≥99%、幻觉率≤1%、空结果合规100%');
}

main().catch((err) => { console.error('评测脚本异常:', err); process.exit(1); });
