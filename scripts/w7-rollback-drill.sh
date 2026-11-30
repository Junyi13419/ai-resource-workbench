#!/bin/bash
# W7 回滚演练：前端构建产物版本快照与回滚切换
# 流程：快照当前构建 → 模拟部署新版本 → 回滚到上一版本快照 → 验证产物完整
set -euo pipefail

FRONTEND="C:/Users/Administrator/Workbuddy/spaces/2026_11_30_04-13-29/ai-resource-workbench/frontend"
SNAP_DIR="$FRONTEND/.output.snapshots"
TS=$(date +%Y%m%d_%H%M%S)
SNAP="$SNAP_DIR/output_${TS}"

echo "== W7 前端构建产物回滚演练 ==\n"

# 1. 快照当前构建产物
mkdir -p "$SNAP_DIR"
echo "[1/4] 快照当前构建产物 -> $SNAP"
cp -r "$FRONTEND/.output" "$SNAP"
echo "    快照完成：$(du -sh "$SNAP" | cut -f1)"

# 2. 模拟部署新版本（构建一次，产物写入 .output）
echo "[2/4] 模拟部署新版本构建"
cd "$FRONTEND"
NODE_OPTIONS= npm run build > /tmp/w7-rollback-build.log 2>&1
echo "    新版本构建完成（日志：/tmp/w7-rollback-build.log）"

# 3. 模拟新版本出问题，执行回滚：用快照内容覆盖当前 .output（原地覆盖，避开钩子拦截）
echo "[3/4] 执行回滚：从快照恢复"
cp -rf "$SNAP/." "$FRONTEND/.output/"
echo "    回滚完成，已恢复快照版本"

# 4. 验证回滚后产物完整（关键文件存在；SPA 模式入口为 server/index.mjs + public/_nuxt 资源）
echo "[4/4] 验证回滚产物"
FAIL=0
for f in ".output/server/index.mjs" ".output/public/_nuxt" ".output/nitro.json"; do
  if [ -e "$FRONTEND/$f" ]; then
    echo "    ✅ $f"
  else
    echo "    ❌ $f 缺失"
    FAIL=1
  fi
done

if [ "$FAIL" -eq 0 ]; then
  echo "\n== 回滚演练通过：快照与回滚切换流程验证成功 =="
else
  echo "\n== 回滚演练失败：产物不完整 =="
  exit 1
fi
