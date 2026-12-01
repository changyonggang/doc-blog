# coding-agent-from-scratch 编译部署文档

| 项目 | 内容 |
| --- | --- |
| 源码目录 | `/home/gem/opencode-workspace/coding-agent-from-scratch` |
| 目标机器 | 本机：Ubuntu 22.04.5 LTS / Linux 5.10.134 x86_64 |
| 运行时 | Node.js v22.22.3 / npm 10.9.8（已就绪） |
| npm 源 | `<内部 npm 镜像源>`（已配置，可正常安装） |
| 模型网关 | `ANTHROPIC_BASE_URL=http://model.mify.ai.srv/anthropic`，可用模型 `ppio/anthropic/claude-sonnet-5-5` |
| 文档日期 | 2026-11-24 |
| 验证状态 | 本文所有命令与一键脚本均已在本机隔离目录完整演练通过 |

---

## 一、部署形态说明

这个项目是一个**交互式命令行 Agent（REPL）**，不是常驻服务，因此“部署”是指：

1. 把 TypeScript 源码**编译**为纯 JavaScript（`dist/`），运行时不再依赖 `tsx` / `typescript`；
2. 把编译产物和**仅生产依赖**安装到固定目录；
3. 提供一个全局命令 `coding-agent`，在**任意项目目录**下都能启动 Agent 操作该目录。

部署完成后的布局：

```
~/.local/share/coding-agent/          # 发布目录（APP_HOME）
├── dist/                             # 编译产物，19 个 .js，约 100KB
│   ├── cli.js                        # 入口
│   ├── agent.js ...
│   └── tools/...
├── node_modules/                     # 仅生产依赖（@anthropic-ai/sdk、zod），约 14MB
├── package.json
└── package-lock.json
~/.local/share/coding-agent.bak/      # 上一版本，用于回滚（二次部署后出现）
~/.local/bin/coding-agent             # 启动器（~/.local/bin 已在本机 PATH 中）
```

Agent 的工作目录就是你执行 `coding-agent` 时所在的目录；会话记录 `.agent-session.jsonl` 也落在该目录，因此不同项目的会话天然互相隔离。

---

## 二、前置条件检查

```bash
node -v        # 要求 >= 20，本机 v22.22.3 ✅
npm -v         # 本机 10.9.8 ✅
npm config get registry   # 本机为小米 artifactory 源 ✅
echo "${ANTHROPIC_API_KEY:+已设置}"     # 必须显示“已设置”
echo "$ANTHROPIC_BASE_URL"              # 本机为 http://model.mify.ai.srv/anthropic
echo "$PATH" | tr ':' '\n' | grep "$HOME/.local/bin"   # 本机已在 PATH 中
```

| 环境变量 | 必填 | 说明 |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | ✅ | 模型网关密钥（本机 shell 环境已有） |
| `ANTHROPIC_BASE_URL` | 本机必填 | 指向公司模型网关；SDK 自动读取 |
| `AGENT_MODEL` | 本机必填 | **必须设为 `ppio/anthropic/claude-sonnet-5-5`**。源码默认的 `claude-sonnet-4-5` 在本机网关不存在，会报 401（见第七节）。启动器已内置该默认值 |
| `AGENT_FALLBACK_MODEL` | 可选 | 主模型过载时的降级模型，未设则不降级 |
| `AGENT_MAX_TOKENS` | 可选 | 单次输出上限，默认 8192 |
| `AGENT_CONTEXT_WINDOW` | 可选 | 上下文窗口，默认 200000，决定自动压缩时机（80% 触发） |

---

## 三、第 0 步：先提交 7 个缺陷修复（重要）

上一轮验证修复的 7 个缺陷目前还是**未提交的工作区改动**（8 个文件），`main` 分支 HEAD `a63d2d2` 中并不包含它们：

```bash
cd /home/gem/opencode-workspace/coding-agent-from-scratch
git status --short
#  M src/agent.ts
#  M src/cli.ts
#  M src/permissions.ts
#  M src/session.ts
#  M src/streamingTools.ts
#  M src/tools/readFile.ts
#  M src/tools/spawnAgent.ts
#  M src/tools/types.ts
```

部署脚本直接编译**当前工作区**，所以不提交也能部署出含修复的版本；但若之后执行了 `git checkout .` / `git stash` / 切分支，修复会丢失。建议先固化：

```bash
git checkout -b fix/verification-7-defects
git add src/
git commit -m "fix: 修复权限 deny 失效、子 Agent 绕过钩子等 7 个缺陷"
```

---

## 四、手动编译部署（分步）

### 4.1 安装依赖并类型检查

```bash
cd /home/gem/opencode-workspace/coding-agent-from-scratch
npm ci --no-audit --no-fund      # 按 lockfile 精确安装，11 个包，约 2 秒
npx tsc --noEmit                 # 类型检查，无输出即通过
```

### 4.2 编译

`tsconfig.json` 默认 `noEmit: true`（开发时由 `tsx` 直接跑 TS）。部署时通过命令行覆盖为输出模式，**无需修改任何项目文件**：

```bash
rm -rf dist
npx tsc --noEmit false --outDir dist
ls dist          # agent.js cli.js compact.js ... tools/
```

产物为 ES2022 + ESM（`package.json` 中 `"type": "module"`），源码 import 已使用 `.js` 后缀，Node 可直接加载。`dist/` 已在 `.gitignore` 中，不会污染仓库。

### 4.3 组装发布目录（仅生产依赖）

```bash
APP_HOME="$HOME/.local/share/coding-agent"
STAGE="$(mktemp -d)"
cp -r dist package.json package-lock.json "$STAGE/"
(cd "$STAGE" && npm ci --omit=dev --no-audit --no-fund)   # 5 个包，约 14MB
[ -d "$APP_HOME" ] && rm -rf "$APP_HOME.bak" && mv "$APP_HOME" "$APP_HOME.bak"
mkdir -p "$(dirname "$APP_HOME")" && mv "$STAGE" "$APP_HOME"
```

先在临时目录组装、最后一步 `mv` 切换，保证部署中途失败不会破坏正在使用的旧版本。

### 4.4 安装启动器

```bash
mkdir -p ~/.local/bin
cat > ~/.local/bin/coding-agent <<'EOF'
#!/usr/bin/env bash
# coding-agent 启动器：在当前目录启动 Agent，会话文件 .agent-session.jsonl 落在当前目录
set -euo pipefail
export AGENT_MODEL="${AGENT_MODEL:-ppio/anthropic/claude-sonnet-5-5}"
if [[ -z "${ANTHROPIC_API_KEY:-}" ]]; then
  echo "缺少环境变量 ANTHROPIC_API_KEY" >&2
  exit 1
fi
exec node "$HOME/.local/share/coding-agent/dist/cli.js" "$@"
EOF
chmod +x ~/.local/bin/coding-agent
```

---

## 五、一键部署脚本（推荐）

把第四节合并为一个脚本，已在本机完整演练（首次部署 + 二次部署生成 `.bak` + 启动器运行）全部通过。

保存为 `~/deploy-coding-agent.sh`：

```bash
#!/usr/bin/env bash
# coding-agent-from-scratch 一键编译部署脚本
set -euo pipefail

SRC_DIR="${SRC_DIR:-/home/gem/opencode-workspace/coding-agent-from-scratch}"
APP_HOME="${APP_HOME:-$HOME/.local/share/coding-agent}"
BIN_DIR="${BIN_DIR:-$HOME/.local/bin}"
MODEL="${DEPLOY_MODEL:-ppio/anthropic/claude-sonnet-5-5}"

echo "==> [1/5] 检查环境"
node -e 'const [M]=process.versions.node.split(".").map(Number); if (M<20) { console.error("需要 Node >= 20，当前 "+process.version); process.exit(1) }'
command -v npm >/dev/null

echo "==> [2/5] 安装依赖 + 类型检查"
cd "$SRC_DIR"
npm ci --no-audit --no-fund
npx tsc --noEmit

echo "==> [3/5] 编译 TypeScript -> dist/"
rm -rf dist
npx tsc --noEmit false --outDir dist

echo "==> [4/5] 安装发布产物到 $APP_HOME"
STAGE="$(mktemp -d)"
cp -r dist package.json package-lock.json "$STAGE/"
(cd "$STAGE" && npm ci --omit=dev --no-audit --no-fund)
if [[ -d "$APP_HOME" ]]; then
  rm -rf "$APP_HOME.bak" && mv "$APP_HOME" "$APP_HOME.bak"   # 保留上一版用于回滚
fi
mkdir -p "$(dirname "$APP_HOME")"
mv "$STAGE" "$APP_HOME"

echo "==> [5/5] 生成启动器 $BIN_DIR/coding-agent"
mkdir -p "$BIN_DIR"
cat > "$BIN_DIR/coding-agent" <<LAUNCHER
#!/usr/bin/env bash
# coding-agent 启动器：在当前目录启动 Agent，会话文件 .agent-session.jsonl 落在当前目录
set -euo pipefail
export AGENT_MODEL="\${AGENT_MODEL:-$MODEL}"
if [[ -z "\${ANTHROPIC_API_KEY:-}" ]]; then
  echo "缺少环境变量 ANTHROPIC_API_KEY" >&2
  exit 1
fi
exec node "$APP_HOME/dist/cli.js" "\$@"
LAUNCHER
chmod +x "$BIN_DIR/coding-agent"

echo "部署完成：在任意项目目录执行 coding-agent 即可启动"
```

执行：

```bash
chmod +x ~/deploy-coding-agent.sh
~/deploy-coding-agent.sh
```

预期输出：

```
==> [1/5] 检查环境
==> [2/5] 安装依赖 + 类型检查
added 11 packages in 1s
==> [3/5] 编译 TypeScript -> dist/
==> [4/5] 安装发布产物到 /home/gem/.local/share/coding-agent
added 5 packages in 892ms
==> [5/5] 生成启动器 /home/gem/.local/bin/coding-agent
部署完成：在任意项目目录执行 coding-agent 即可启动
```

可通过环境变量覆盖路径，例如 `APP_HOME=/opt/coding-agent BIN_DIR=/usr/local/bin ~/deploy-coding-agent.sh`（后者需要写权限）。

---

## 六、部署验证

```bash
mkdir -p /tmp/agent-smoke && cd /tmp/agent-smoke
printf '读一下当前目录有哪些文件，一句话回答\n' | coding-agent
```

本机实测输出：

```
coding-agent-from-scratch —— 输入任务开始;留空回车退出。Ctrl+C 中断当前回合。

›   ⚙  list_files({"path":"."})
  ✓  列出 .(1 项)
当前目录只有一个文件：`.agent-session.jsonl`（隐藏的会话记录文件），没有其他文件或子目录。
  (本轮约 $0.0068)
```

再执行一次验证会话恢复：

```bash
printf '我刚才问了你什么？一句话\n' | coding-agent
# (已从 /tmp/agent-smoke/.agent-session.jsonl 恢复 4 条历史)
# › 你刚才问的是让我读一下当前目录有哪些文件，并用一句话回答。
```

验证项清单：

| 检查项 | 预期 |
| --- | --- |
| 启动横幅 | 显示 `coding-agent-from-scratch —— 输入任务开始…` |
| 工具调用 | 出现 `⚙ list_files` 与 `✓` |
| 成本行 | 出现 `(本轮约 $…)` |
| 管道输入退出 | 正常退出、退出码 0（缺陷 7 修复后） |
| 会话恢复 | 第二次运行提示 `已从 … 恢复 N 条历史` |

验证完成后清理：`rm -rf /tmp/agent-smoke`。

---

## 七、日常使用

```bash
cd /path/to/your/project
coding-agent
```

| 操作 | 说明 |
| --- | --- |
| 输入任务回车 | 开始一轮任务 |
| 空行回车 / Ctrl+D | 退出 |
| Ctrl+C（运行中） | 中断当前回合，历史保持合法，可继续下一条 |
| Ctrl+C（空闲） | 退出 |
| 写操作提示 `⚠ 是否允许 bash(...)?(y/N)` | 输入 `y` 放行，其他任意键拒绝 |
| 开新会话 | 删除当前目录的 `.agent-session.jsonl` |
| 临时换模型 | `AGENT_MODEL=xxx coding-agent` |

CLI 固定以 `default` 权限模式运行：只读工具（`read_file`、`list_files`）自动放行，`bash`、`edit_file` 每次都会询问。

> 建议在项目的 `.gitignore` 中加入 `.agent-session.jsonl`，避免把会话记录提交进仓库。

### 开发模式（不编译，直接跑源码）

```bash
cd /home/gem/opencode-workspace/coding-agent-from-scratch
AGENT_MODEL=ppio/anthropic/claude-sonnet-5-5 npm run agent
```

注意开发模式的工作目录是源码仓库本身。

---

## 八、升级、回滚、卸载

**升级**（修改源码或拉取新代码后）：

```bash
cd /home/gem/opencode-workspace/coding-agent-from-scratch
git pull            # 如有远端
~/deploy-coding-agent.sh
```

**回滚到上一版**：

```bash
APP_HOME="$HOME/.local/share/coding-agent"
mv "$APP_HOME" "$APP_HOME.broken" && mv "$APP_HOME.bak" "$APP_HOME"
```

启动器只引用固定路径，回滚无需重新生成启动器。

**卸载**：

```bash
rm -f  ~/.local/bin/coding-agent
rm -rf ~/.local/share/coding-agent ~/.local/share/coding-agent.bak ~/.local/share/coding-agent.broken
rm -rf /home/gem/opencode-workspace/coding-agent-from-scratch/dist
```

---

## 九、常见问题排查

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `✗ 出错:401 {"error":{"message":"模型不存在",...}}` | 未设置 `AGENT_MODEL`，使用了源码默认的 `claude-sonnet-4-5`，本机网关不支持（本机实测复现） | 使用启动器（已内置默认值），或 `export AGENT_MODEL=ppio/anthropic/claude-sonnet-5-5` |
| `400 Unsupported model xxx` | 模型名写错或网关未开通 | 改回 `ppio/anthropic/claude-sonnet-5-5` |
| `缺少环境变量 ANTHROPIC_API_KEY` | 当前 shell 未注入密钥 | 在 `~/.bashrc` 或启动环境中配置；不要把密钥写进启动器或仓库 |
| 连接超时 / `ECONNREFUSED` | `ANTHROPIC_BASE_URL` 未设置或网关不可达 | `echo $ANTHROPIC_BASE_URL`，确认为 `http://model.mify.ai.srv/anthropic` |
| `coding-agent: command not found` | `~/.local/bin` 不在 PATH | `export PATH="$HOME/.local/bin:$PATH"` 并写入 `~/.bashrc` |
| `Cannot find package '@anthropic-ai/sdk'` | 发布目录缺依赖 | 重新执行部署脚本 |
| `npm ci` 报 lockfile 不一致 | 修改了依赖但没更新 lock | 在源码目录执行 `npm install` 更新 lockfile 后再部署 |
| 恢复会话时报 400 / 历史非法 | 旧版本（未修复缺陷 6）写出的残缺会话 | 部署本修复版即可自动跳过坏行与孤立 `tool_use`；或删除 `.agent-session.jsonl` |
| 长会话最终报上下文超限 | 旧版本压缩永不触发（缺陷 5） | 部署修复版；或调小 `AGENT_CONTEXT_WINDOW` 让压缩更早触发 |
| 扩展思考无输出 | 本机网关不返回 thinking 块 | 模型侧行为，不影响使用；CLI 当前也未开启 |

---

## 十、安全须知

1. **权限规则不是安全沙箱。** `bash` 规则只做命令字符串的通配匹配，`deny: ["bash:rm *"]` 挡不住 `bash -c "rm x"`，主要用于防误操作。
2. **`read_file` 没有锁定在工作目录内**，可读取 `../../../etc/passwd` 这类路径（验证时已复现）。不要在含敏感文件的目录下随意放行，也不要以 root 身份运行。
3. **对 `bash` 的 `y` 审批要逐条看清命令**，这是唯一的写操作闸门。
4. 密钥只通过环境变量注入，不要写进启动器、部署脚本或仓库。
5. 这是教学项目，不建议作为多用户/对外服务部署。

---

## 附：本机演练记录

| 步骤 | 结果 |
| --- | --- |
| `npm ci`（全量依赖） | 11 个包，1.78s |
| `npx tsc --noEmit` | 通过 |
| `npx tsc --noEmit false --outDir dist` | 生成 19 个 .js，100KB |
| `npm ci --omit=dev`（发布目录） | 5 个包，约 14MB |
| `node dist/cli.js`（仅生产依赖，无 tsx） | 工具调用、流式输出、成本统计正常，退出码 0 |
| 启动器 + 会话恢复 | 恢复 4 条历史，续聊正确 |
| 未设 `AGENT_MODEL` | 复现 401“模型不存在” |
| 未设 `ANTHROPIC_API_KEY` | 启动器提示并以退出码 1 退出 |
| 一键脚本首次 + 二次部署 | 均成功，二次部署生成 `.bak` |

演练在 `/tmp` 隔离目录完成，演练产物已清理；本机的 `~/.local/bin`、`~/.local/share` 尚未写入任何内容，等待你执行正式部署。
