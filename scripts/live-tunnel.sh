#!/usr/bin/env bash
# 公网实时大屏隧道启动脚本
#
# 作用：把本机实时应用（前端 3001，经同源 /api 代理到后端 3000 → 本机 PostgreSQL）
#       通过 pinggy 免费隧道暴露到公网，使公网链接能访问"真·实时数据"大屏。
#
# 访问地址（大屏）：脚本运行后日志中打印的 https://xxx.free.pinggy.net/screen-live.html
# 浏览器首次访问会看到 pinggy 的 Caution 确认页，点 "Enter site" 即可（每个浏览器一次）。
#
# 重要限制：
#   - 免费隧道 60 分钟过期，过期后重新运行本脚本会分配新 URL
#   - 依赖本机四个进程保活：PostgreSQL(5432) + 后端(3000) + 前端(3001) + 本隧道
#   - 这是演示/临时分享方案；长期稳定公网实时服务需要完整云化（后端+数据库上云）
#
# 用法：
#   bash scripts/live-tunnel.sh
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG="$ROOT/pinggy-tunnel.log"
: > "$LOG"

echo "[live-tunnel] 前置检查…"
# 检查 PG / 后端 / 前端
curl -s -m 5 http://127.0.0.1:3000/api/v1/health | grep -q '"db":"ok"' \
  || { echo "[live-tunnel] 后端或数据库未就绪，请先启动 PG 与生产实例"; exit 1; }
curl -s -m 5 -o /dev/null http://127.0.0.1:3001/screen-live.html \
  || { echo "[live-tunnel] 前端 3001 未提供 screen-live.html，请先重建并启动前端"; exit 1; }

echo "[live-tunnel] 启动 pinggy 隧道（免费版 60 分钟）…"
echo "[live-tunnel] 大屏地址将在下方打印，格式： https://xxxx.free.pinggy.net/screen-live.html"
echo "[live-tunnel] 日志：$LOG"
echo ""

# 持续向 ssh 发送换行以维持免费隧道会话
(while true; do printf '\n'; sleep 300; done) \
  | ssh -tt -p 443 -R0:127.0.0.1:3001 \
      -o StrictHostKeyChecking=no \
      -o ServerAliveInterval=30 \
      a.pinggy.io 2>&1 | tee "$LOG"
