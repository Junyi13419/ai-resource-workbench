/**
 * 账户功能流程验证：注册 / 登录 / 退出 / 数据按账户隔离 / 积分系统 / 推广邀请
 */
const fs = require('fs');
const vm = require('vm');
const store = {};
const elements = {};
function makeEl(id) {
  return {
    id, innerHTML: '', textContent: '', value: '',
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
    querySelectorAll() { return []; }, offsetWidth: 100,
    scrollTop: 0, scrollHeight: 0, disabled: false,
  };
}
const document = {
  getElementById(id) { if (!elements[id]) elements[id] = makeEl(id); return elements[id]; },
  querySelectorAll() { return []; },
  createElement() { return makeEl('dyn'); },
  body: makeEl('body'),
};
const sandbox = {
  document,
  localStorage: {
    getItem: (k) => (store[k] !== undefined ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  },
  window: { addEventListener() {}, scrollTo() {}, open() {} },
  location: { hash: '#/me', replace() {}, origin: 'https://shenji.example', pathname: '/app.html' },
  navigator: {},
  console, setTimeout() { return 0; }, clearTimeout() {},
  Date, URLSearchParams, Number, String, Array, Object, JSON, RegExp, Math,
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('app.js', 'utf-8'), sandbox);

let errors = [];
function check(name, cond, detail) {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' | ' + detail : ''}`);
  if (!cond) errors.push(name);
}

// ===== 基础账户流程 =====
let r = vm.runInContext('registerUser("alice", "pass123")', sandbox);
check('注册 alice', r.ok === true, JSON.stringify(r));

r = vm.runInContext('registerUser("alice", "pass123")', sandbox);
check('重复注册应失败', r.ok === false, JSON.stringify(r));

r = vm.runInContext('registerUser("ab", "pass123")', sandbox);
check('短用户名应失败', r.ok === false, JSON.stringify(r));

r = vm.runInContext('registerUser("bob", "123")', sandbox);
check('短密码应失败', r.ok === false, JSON.stringify(r));

r = vm.runInContext('loginUser("alice", "wrong")', sandbox);
check('错误密码应失败', r.ok === false, JSON.stringify(r));

r = vm.runInContext('loginUser("alice", "pass123")', sandbox);
check('登录 alice', r.ok === true, JSON.stringify(r));

const k = vm.runInContext('userKey("claims")', sandbox);
check('登录后 userKey 隔离', k === 'u_alice_claims', k);

vm.runInContext('claims.unshift({id:1,title:"测试",platform:"deepseek",claim_method:"free",quota:"",time:"now"}); store.set(userKey("claims"), claims);', sandbox);
check('alice 领取数=1', vm.runInContext('claims.length', sandbox) === 1);

vm.runInContext('logoutUser()', sandbox);
check('退出后回到匿名空间', vm.runInContext('userKey("claims")', sandbox) === 'anon_claims');
check('退出后匿名领取数=0', vm.runInContext('claims.length', sandbox) === 0);

vm.runInContext('loginUser("alice", "pass123")', sandbox);
check('重新登录后数据恢复', vm.runInContext('claims.length', sandbox) === 1);

r = vm.runInContext('registerUser("bob", "pass123")', sandbox);
check('注册 bob', r.ok === true);
check('bob 数据独立（0 领取）', vm.runInContext('claims.length', sandbox) === 0);

// ===== 积分系统 =====
// 注册赠送 100 积分
vm.runInContext('loginUser("alice", "pass123")', sandbox);
check('alice 注册积分=100', vm.runInContext('pointsBalance()', sandbox) === 100, String(vm.runInContext('pointsBalance()', sandbox)));

// 签到 +10
r = vm.runInContext('checkIn()', sandbox);
check('签到成功', r.ok === true, JSON.stringify(r));
check('签到后积分=110', vm.runInContext('pointsBalance()', sandbox) === 110);

// 同一天重复签到应失败
r = vm.runInContext('checkIn()', sandbox);
check('当日重复签到应失败', r.ok === false, JSON.stringify(r));
check('重复签到不加分，积分仍=110', vm.runInContext('pointsBalance()', sandbox) === 110);

// 领取 +5
vm.runInContext('addPoints("领取资源", 5, "测试资源")', sandbox);
check('领取加分后积分=115', vm.runInContext('pointsBalance()', sandbox) === 115);

// 收藏 +2 / 订阅 +3
vm.runInContext('addPoints("收藏资源", 2)', sandbox);
vm.runInContext('addPoints("订阅更新", 3)', sandbox);
check('收藏+订阅后积分=120', vm.runInContext('pointsBalance()', sandbox) === 120);

// 积分流水记录
const logLen = vm.runInContext('pointsLog().length', sandbox);
check('积分流水=5 条', logLen === 5, String(logLen));

// 积分按账户隔离
vm.runInContext('logoutUser()', sandbox);
check('退出后匿名积分=0', vm.runInContext('pointsBalance()', sandbox) === 0);
vm.runInContext('loginUser("bob", "pass123")', sandbox);
check('bob 积分独立（注册 100）', vm.runInContext('pointsBalance()', sandbox) === 100);

// ===== 推广邀请机制 =====
// alice 重新登录，查看邀请码
vm.runInContext('loginUser("alice", "pass123")', sandbox);
const aliceCode = vm.runInContext('myInviteCode()', sandbox);
check('alice 有邀请码', /^[A-Z0-9]{8}$/.test(aliceCode), aliceCode);

// bob 退出后用 alice 邀请码注册新账户 carol
vm.runInContext('logoutUser()', sandbox);
r = vm.runInContext(`registerUser("carol", "pass123", "${aliceCode}")`, sandbox);
check('carol 使用邀请码注册成功', r.ok === true, JSON.stringify(r));
check('carol 注册积分=150（100+50）', vm.runInContext('pointsBalance()', sandbox) === 150, String(vm.runInContext('pointsBalance()', sandbox)));

// alice 应得邀请奖励 20
vm.runInContext('loginUser("alice", "pass123")', sandbox);
check('alice 邀请奖励到账，积分=140（120+20）', vm.runInContext('pointsBalance()', sandbox) === 140, String(vm.runInContext('pointsBalance()', sandbox)));
check('alice 邀请计数=1', vm.runInContext('(users.find(u=>u.username==="alice").inviteCount||0)', sandbox) === 1);
check('alice 邀请收益=20', vm.runInContext('(users.find(u=>u.username==="alice").inviteEarned||0)', sandbox) === 20);
check('carol 记录邀请人=alice', vm.runInContext('(users.find(u=>u.username==="carol").invitedBy)', sandbox) === 'alice');

// 无效邀请码注册应失败
vm.runInContext('logoutUser()', sandbox);
r = vm.runInContext('registerUser("dave", "pass123", "BADCODE9")', sandbox);
check('无效邀请码应失败', r.ok === false, JSON.stringify(r));

// 自己的邀请码不能用于自己
vm.runInContext('loginUser("alice", "pass123")', sandbox);
const selfCode = vm.runInContext('myInviteCode()', sandbox);
r = vm.runInContext(`registerUser("alice2", "pass123", "${selfCode}")`, sandbox);
check('用自己的邀请码应失败', r.ok === false, JSON.stringify(r));

// 邀请链接生成
vm.runInContext('loginUser("alice", "pass123")', sandbox);
const link = vm.runInContext('inviteLink()', sandbox);
check('邀请链接包含邀请码', link.includes(aliceCode) && link.includes('#/register?inv='), link);

// ===== 个人资料 / 头像 =====
// 内置头像数量
check('内置头像=5 组', vm.runInContext('AVATARS.length', sandbox) === 5);
check('avatarSrc 返回路径', vm.runInContext('avatarSrc("av3")', sandbox).includes('av3.jpg'));
check('未知头像回退默认', vm.runInContext('avatarSrc("nope")', sandbox) === vm.runInContext('AVATARS[0].src', sandbox));

// 新账户默认资料
vm.runInContext('loginUser("alice", "pass123")', sandbox);
let prof = vm.runInContext('currentProfile()', sandbox);
check('默认昵称=用户名', prof.nickname === 'alice', prof.nickname);
check('默认头像=av1', prof.avatar === 'av1', prof.avatar);
check('默认性别为空', prof.gender === '');

// 保存资料
r = vm.runInContext('saveProfile({nickname:"神机小姐姐", gender:"female", bio:"AI 副业探索者", region:"广东 · 深圳", birthday:"1995-06-01", email:"a@b.com"})', sandbox);
check('保存资料成功', r.ok === true, JSON.stringify(r));
prof = vm.runInContext('currentProfile()', sandbox);
check('昵称已更新', prof.nickname === '神机小姐姐', prof.nickname);
check('性别已更新', prof.gender === 'female', prof.gender);
check('签名已更新', prof.bio === 'AI 副业探索者', prof.bio);
check('地区已更新', prof.region === '广东 · 深圳', prof.region);
check('生日已更新', prof.birthday === '1995-06-01', prof.birthday);
check('邮箱已更新', prof.email === 'a@b.com', prof.email);

// 切换头像
r = vm.runInContext('saveProfile({avatar:"av4"})', sandbox);
check('切换头像成功', r.ok === true, JSON.stringify(r));
check('头像已切换为 av4', vm.runInContext('currentProfile().avatar', sandbox) === 'av4');

// 非法头像
r = vm.runInContext('saveProfile({avatar:"avX"})', sandbox);
check('非法头像应失败', r.ok === false, JSON.stringify(r));

// 昵称超长
r = vm.runInContext('saveProfile({nickname:"' + 'x'.repeat(21) + '"})', sandbox);
check('昵称超长应失败', r.ok === false, JSON.stringify(r));

// 签名超长
r = vm.runInContext('saveProfile({bio:"' + 'y'.repeat(61) + '"})', sandbox);
check('签名超长应失败', r.ok === false, JSON.stringify(r));

// 邮箱格式
r = vm.runInContext('saveProfile({email:"not-an-email"})', sandbox);
check('非法邮箱应失败', r.ok === false, JSON.stringify(r));

// 昵称留空回退用户名
r = vm.runInContext('saveProfile({nickname:"   "})', sandbox);
check('昵称留空回退用户名', vm.runInContext('currentProfile().nickname', sandbox) === 'alice');

// 等级计算
check('等级 0 分=新手', vm.runInContext('levelOf(0).name', sandbox) === '新手');
check('等级 200 分=进阶', vm.runInContext('levelOf(200).name', sandbox) === '进阶');
check('等级 1000 分=大神', vm.runInContext('levelOf(1000).name', sandbox) === '大神');

// 资料按账户隔离：bob 资料独立
vm.runInContext('loginUser("bob", "pass123")', sandbox);
prof = vm.runInContext('currentProfile()', sandbox);
check('bob 资料独立（默认昵称）', prof.nickname === 'bob', prof.nickname);
check('bob 头像独立（默认 av1）', prof.avatar === 'av1', prof.avatar);

console.log(errors.length ? `\n❌ ${errors.length} 项失败: ${errors.join('; ')}` : '\n✅ 账户/积分/推广/资料流程验证全部通过');
process.exit(errors.length ? 1 : 0);
