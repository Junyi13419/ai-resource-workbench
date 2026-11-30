// 用 jsdom 风格静态校验：直接读取 screen.html 的 JS 逻辑并模拟关键断言
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../demo-site/screen.html', import.meta.url), 'utf8');
const checks = [
  ['Tab 切换 300ms 缓动', /duration:300/.test(html)],
  ['Tab 数据映射', /TAB_INFO/.test(html) && /platform:/.test(html) && /category:/.test(html)],
  ['平台下钻绑定', /data-pf/.test(html) && /addEventListener\('click'/.test(html)],
  ['领取方式下钻', /data-claim/.test(html)],
  ['标签下钻', /data-tag/.test(html)],
  ['环形图下钻', /data-donut/.test(html)],
  ['下钻浮层显示逻辑', /classList\.add\('show'\)/.test(html)],
  ['ESC 关闭浮层', /Escape/.test(html)],
  ['hover 样式', /:hover/.test(html)],
  ['缩放铺满无黑边', /Math\.max\(innerWidth\/1920/.test(html)],
  ['入场动画', /@keyframes rise/.test(html)],
  ['呼吸动效', /@keyframes breathe/.test(html)],
  ['光轨滚动', /@keyframes dash/.test(html) && /orbit-dash/.test(html)],
  ['真实资源数据', /DeepSeek 新用户免费额度/.test(html) && /硅基流动图像生成免费额度/.test(html)],
];
let pass = 0;
for (const [name, ok] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (ok) pass++; }
console.log(`\n${pass}/${checks.length} 通过`);
process.exit(pass === checks.length ? 0 : 1);
