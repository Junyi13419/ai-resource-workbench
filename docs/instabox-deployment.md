# InstaBox 服务器部署（神机大屏）

把大屏部署到用户自己的 InstaBox 机器（`chen-clan`），数据读本地真实快照，不依赖云端 SDK / Origin 白名单。

## 一、当前状态

| 项 | 值 |
|---|---|
| 机器 | `chen-clan`（m_agq6jm2ggg6rtkganwn5crtvpa），Debian 13，4vCPU/8GB |
| 部署目录 | `/data/shenji-site`（持久盘 /data） |
| 站内服务 | `python3 -m http.server 8080`，后台 job `8fdd8ad6` |
| 公网 URL | <https://8080-agq6jm2ggg6rtkganwn5crtvpa.instabox.tech> |
| 数据文件 | `/data/shenji-site/data.json`（本机真实库导出，30s 轮询） |
| 已有项目 | 宗祠站在 8090（nginx 容器），未改动 |

## 二、架构（为什么去掉云端 SDK）

WorkBuddy 云 SDK 有 **Origin 白名单**，部署到 InstaBox 域名（`*.instabox.tech`）时跨域读取被拒，大屏显示"连接中断"。
因此 InstaBox 版改为**本地自包含**：

```
浏览器 --HTTPS--> InstaBox 端口代理 --HTTP--> 机器内 python http.server:8080
                                                  ├─ index.html（大屏，无外部 SDK）
                                                  └─ data.json（真实数据快照，30s 轮询）
```

数据由本机脚本 `scripts/instabox-deploy.mjs` 从本机 API 拉取并推送，见第四节。

## 三、部署/同步命令

一键（本机后端 + PG 需运行）：

```bash
cd ai-resource-workbench
NODE_OPTIONS= ARW_USER_TOTAL=79 node scripts/instabox-deploy.mjs
```

脚本做四件事：本机 API 拉 stats+resources → 生成 `deploy-instabox/data.json` → `instabox push` 到机器 → 远端 curl 验证。

手动等价命令（Windows/Git Bash 需 `MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'`）：

```bash
npx -y instabox@latest push -p chen-clan deploy-instabox/ /data/shenji-site --all
npx -y instabox@latest exec chen-clan -- 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/'
```

服务重启（机器空闲 30 分钟会自动挂起；端口 URL 访问会自动唤醒，但**进程不会自动重启**，需手动）：

```bash
npx -y instabox@latest exec --background chen-clan -- 'cd /data/shenji-site && python3 -m http.server 8080 --bind 0.0.0.0'
```

## 四、自定义域名 shenji4131.cc.cd

### 现状（2026-12-01 诊断）

- `cc.cd` 是真实二级域，权威 NS 为 `a.ns.dnshe.org` / `b.ns.dnshe.org`（dnshe.org 托管）。
- `shenji4131.cc.cd` **在公网 DNS 不存在**（NXDOMAIN），子域尚未创建任何记录。
- InstaBox 机器**无固定入站公网 IP**（出口 IP `34.209.99.76` 不能从外网访问），不能用 A 记录直连。
- InstaBox **不托管自定义域名/证书**，官方方案是在自己的域名上跑反向代理指向 port URL。

### 可行方案（需用户在 dnshe.org 面板操作）

1. **URL 转发（最简单）**：在 dnshe.org 给 `shenji4131.cc.cd` 加 URL 转发到
   `https://8080-agq6jm2ggg6rtkganwn5crtvpa.instabox.tech`。
   若服务商只支持显式跳转，地址栏会显示 InstaBox 域名。
2. **CNAME + 反向代理**：把域名 CNAME 到一台自有固定 IP 主机，在该主机用 Caddy 反代：

   ```
   shenji4131.cc.cd {
     reverse_proxy https://8080-agq6jm2ggg6rtkganwn5crtvpa.instabox.tech {
       header_up Host {upstream_hostport}
     }
   }
   ```

   Caddy 自动申请证书。关键：反代必须把 `Host` 改成 InstaBox 端口主机名。
3. **Cloudflare Worker**：把 `cc.cd` 的 NS 迁到 Cloudflare（影响其他子域，慎用），
   Worker 反代到 port URL，免费额度 10 万请求/日。

> 无论哪种方案，前提是 `shenji4131.cc.cd` 的 DNS 记录已创建。当前 NXDOMAIN，需先在 dnshe.org 加记录。

## 五、数据更新策略权衡

- **当前（已实现）**：本地快照 + 按需一键同步。数据真实、零成本、稳定。
- **服务器常驻后端 + PG**：InstaBox 免费机 30 分钟空闲自动挂起、单轮最长运行 120–480 分钟且有冷却期，
  常驻后端不可靠；且需把后端数据层+数据库整套搬上服务器，属独立工程。未采用。
- **服务器定时采集**：可在机器上跑 cron 定时生成 data.json，但采集源仍需后端/外部 API，
  且机器挂起时定时任务不运行，收益有限。如需要可后续补。

## 六、访问

- 立即可用：<https://8080-agq6jm2ggg6rtkganwn5crtvpa.instabox.tech>
- 自定义域名：待 DNS 记录创建 + 反代配置后启用。
