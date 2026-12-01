# pi 项目 Onboarding 指南

> 项目：`/home/gem/opencode-workspace/pi`（earendil-works/pi monorepo，原 `pi-mono`）
> 快照：`5a14e69c0`（2026-11-18），所有公开包统一版本 `1.5.2`（锁步发布）
> 系列文档：2026-11-19 pi 专题（索引见《2026-11-19-pi系列文档索引.md》，配套图见《2026-11-19-pi架构图解.html》）
> 方法：以 `README.md`、`AGENTS.md`、`CONTRIBUTING.md`、`SECURITY.md`、`packages/coding-agent/docs/*`（约 1.1 万行）、`packages/ai/README.md`、`packages/agent/README.md`、`packages/durable/README.md` 为主线，逐项对照源码核实默认值与常量。

---

## 0. 一句话认识 pi

**pi 是一个“最小内核 + 可扩展”的编码 agent harness。** 官方定位：

> Pi is a minimal, extensible agent harness that you can make your own. … Pi ships with powerful defaults but skips features like sub-agents and plan mode.

几个关键取舍贯穿全仓：

| 取舍 | 具体表现 |
| --- | --- |
| **内核极简** | 默认只有 4 个工具：`read`、`bash`、`edit`、`write`；没有子 agent、计划模式、权限审批、记忆系统 |
| **一切靠扩展** | Extension（TypeScript 模块，进程内）可注册工具、命令、Provider、虚拟模型、MCP 服务、UI、事件钩子；通过 Pi Package（npm/git）分发 |
| **无内置沙箱** | “Pi does not include a built-in permission system”——安全边界交给容器/VM/OpenShell/Gondolin |
| **会话即树** | 会话是 JSONL 追加写的 entry 树，压缩、分支、上下文编辑全部是“追加新 entry”，原始历史永不删除 |
| **缓存友好** | 系统提示词和工具集变化以“中途 system message 补丁”表达，不改写前缀 |

仓库里除了 CLI（`pi`）还有一条正在演进的新路线：`pi-durable`（持久化 agent 运行时）+ `chord`（跨进程对象运行时）+ `apps/p2`、`apps/p3`（自托管多端 Pi 应用，实验性）。

---

## 1. 仓库地图

### 1.1 顶层目录

| 路径 | 作用 |
| --- | --- |
| `packages/` | 12 个 npm 包（见 1.2） |
| `apps/p2` | 实验性自托管 Pi Durable UI（Web/TUI/Discord），基于 Chord 插件；README 明确“prototype, will be gone soon” |
| `apps/p3` | p2 的继任者：“one Pi per person”，基于 Chord v2，按 slice 构建中 |
| `apps/p2-mac` | p2 的 macOS 外壳 |
| `scripts/` | 构建、检查、发布、模型目录发布、统计脚本（`release.mjs`、`build-binaries.sh`、`check-pinned-deps.mjs` 等） |
| `.github/workflows/` | CI、二进制构建与发布、Nix、npm audit、贡献者门禁等 16 个工作流 |
| `.pi/` | 仓库自用的 pi 资源：`skills/`（release、add-llm-provider、interactive-testing…）、`prompts/`、`extensions/` |
| `nix/`、`flake.nix` | Nix 构建（离线，模型目录 pin 在 `nix/model-catalog.json`） |
| `AGENTS.md` | 人与 agent 共用的开发规则（代码风格、命令、Git 安全、发布） |
| `test.sh` / `pi-test.sh` | 跑非 e2e 测试 / 从源码运行 pi |

### 1.2 包一览（源码行数为 `src/**/*.ts` 粗略统计）

| 包 | npm 名 | 规模 | 职责 |
| --- | --- | --- | --- |
| `ai` | `@earendil-works/pi-ai` | ~2.9 万 | 统一多 Provider LLM API：43 个内置 Provider、10 种聊天 wire API（另有 1 种图像、4 种分类 API）、凭据/OAuth、模型目录、缓存保活策略、重试与溢出识别、遥测 span |
| `agent` | `@earendil-works/pi-agent-core` | ~2.5 千 | 通用 agent 循环：`agentLoop`、`Agent` 类、工具准备/并行执行、steer/follow-up 队列、`prepareRequest`/`finishTurn` 钩子 |
| `coding-agent` | `@earendil-works/pi-coding-agent` | ~7.9 万 | `pi` CLI：会话管理、压缩、扩展系统、资源加载、内置工具、TUI/print/JSON/RPC 模式、SDK、MCP/codemode/llama.cpp 内置扩展 |
| `tui` | `@earendil-works/pi-tui` | ~2 万 | 差分渲染终端 UI 库（CSI 2026 同步输出、全屏/主屏两种渲染器） |
| `codemode` | `@earendil-works/pi-codemode` | ~3 千 | QuickJS(WASM) 沙箱，脚本只能调用注入的工具 |
| `mcp` | `@earendil-works/pi-mcp` | ~4.8 千 | 独立 MCP 客户端（stdio / streamable HTTP / OAuth） |
| `schema` | `@earendil-works/pi-schema` | ~4.9 千 | 无 eval 的 JSON Schema 校验（2020-12 / draft 7） |
| `telemetry` | `@earendil-works/pi-telemetry` | ~1.6 千 | 厂商中立的 span/指标契约与内存参考实现 |
| `durable` | `@earendil-works/pi-durable` | ~3.6 万 | 持久化 agent harness：先落盘后展示、任务状态机、崩溃恢复、子 agent、钩子（实验性） |
| `chord` | `@earendil-works/chord` | ~6.7 万 | 跨进程对象运行时：契约、文档、存储、链接、热重载插件、HTTP、worker、Web/TUI 客户端 |
| `env` | `@earendil-works/pi-env` | ~2.6 千 | Durable 的远程执行环境：SSH 部署的 Rust 小守护进程 |
| `evals` | `@earendil-works/pi-evals` | ~1.4 千 | 基于 vitest-evals 的行为评测（含“有/无文档”对照） |

**依赖方向**（构建顺序见根 `package.json` 的 `build` 脚本）：

```text
telemetry → schema → chord → tui → codemode → mcp → ai → durable → env → agent → coding-agent
```

`coding-agent` 只依赖 `agent`、`ai`、`codemode`、`mcp`、`tui`，**不依赖** `durable`/`chord`。也就是说：今天的 `pi` CLI 是“经典”运行时；`durable` + `chord` 是 p2/p3 的新运行时。

### 1.3 `coding-agent/src` 源码分区

| 目录 | 内容 | 关键文件 |
| --- | --- | --- |
| `src/main.ts`、`cli/` | 参数解析、首次设置、项目信任、会话选择、模式分派 | `main.ts`（1083 行） |
| `src/core/` | 会话核心 | `agent-session.ts`（4578 行，核心编排）、`session-manager.ts`（JSONL 树）、`settings-manager.ts`、`resource-loader.ts`、`model-runtime.ts`、`model-resolver.ts`、`system-prompt.ts`、`cache-warmer.ts`、`auth-storage.ts`、`trust-manager.ts`、`package-manager.ts`（3029 行） |
| `src/core/compaction/` | 压缩与分支摘要 | `compaction.ts`、`branch-summarization.ts`、`utils.ts` |
| `src/core/extensions/` | 扩展系统 | `types.ts`（2358 行，事件与 API 类型）、`runner.ts`、`loader.ts`（jiti 加载） |
| `src/core/tools/` | 8 个内置工具 + 截断 + 文件写队列 | `bash.ts`、`edit.ts`、`read.ts`、`truncate.ts`、`file-mutation-queue.ts` |
| `src/extensions/` | 内置扩展 | `mcp/`、`codemode/`、`tool-search/`、`llama/` |
| `src/modes/` | 四种界面 | `interactive/`（TUI 组件 49 个）、`print-mode.ts`、`rpc/` |
| `src/bun/` | Bun 单文件二进制入口 | `cli.ts`、`sandbox-env-setup.ts` |
| `docs/`、`examples/` | 41 篇用户文档、79 个示例扩展、SDK 示例 | `docs/extensions.md`（3367 行） |

---

## 2. 核心架构

### 2.1 分层

```mermaid
flowchart TB
    subgraph Entry["入口层"]
        TUI["交互 TUI<br/>InteractiveMode"]
        Print["print / json 模式"]
        RPC["RPC 模式<br/>stdin/stdout JSONL"]
        SDK["SDK<br/>createAgentSession()"]
    end
    subgraph Session["会话层 coding-agent/core"]
        AS["AgentSession<br/>编排：压缩/重试/虚拟模型/提示词/工具装配"]
        SM["SessionManager<br/>JSONL entry 树"]
        ER["ExtensionRunner<br/>事件总线 + 钩子"]
        RL["ResourceLoader<br/>扩展/技能/模板/主题/上下文文件"]
        MR["ModelRuntime<br/>Provider 组合 + 凭据 + 虚拟模型"]
    end
    subgraph Core["内核层"]
        Agent["pi-agent-core<br/>Agent / agentLoop"]
        Tools["内置工具<br/>read bash edit write grep find ls powershell"]
    end
    subgraph AI["模型层 pi-ai"]
        Models["Models 集合<br/>Provider 路由"]
        APIs["10 种聊天 API + 图像/分类 API<br/>anthropic-messages / openai-responses / ..."]
    end
    Entry --> AS
    AS --> SM
    AS --> ER
    AS --> RL
    AS --> MR
    AS --> Agent
    Agent --> Tools
    Agent --> Models
    MR --> Models
    Models --> APIs
```

职责边界：

- **`pi-agent-core` 只认抽象**：`AgentMessage`、`AgentTool`、`StreamFn`，以及 `transformContext`、`convertToLlm`、`prepareRequest`、`prepareNextTurn`、`finishTurn`、`beforeToolCall`、`afterToolCall`、`getSteeringMessages`、`getFollowUpMessages` 等回调。
- **`AgentSession` 把策略注入回调**：用 `SessionManager.buildSessionProjection()` 作为每次请求的权威上下文；在 `prepareNextTurn` 里做阈值压缩、刷新提示词段；在 `prepareRequest` 里做虚拟模型路由；在 `beforeToolCall`/`afterToolCall` 里触发扩展 `tool_call`/`tool_result` 事件。
- **`pi-ai` 屏蔽 Provider 差异**：统一事件流（`start/text_*/thinking_*/toolcall_*/done/error`）、统一 `Usage`、跨 Provider 历史转换（换模型时丢弃 thinking 块）。

### 2.2 启动流程（`src/main.ts`）

```text
parseArgs → runMigrations → firstTimeSetup(首次) → createSessionManager
  → 项目信任判定(project_trust 事件 → trust.json → defaultProjectTrust)
  → createAgentSessionServices(Settings/ModelRuntime/ResourceLoader 加载扩展、技能、模板、主题、上下文文件)
  → resolveModelScope(--models / enabledModels)
  → createAgentSessionFromServices(选模型、思考等级、工具集)
  → readPipedStdin / prepareInitialMessage(@file、图片)
  → 分派：runRpcMode | InteractiveMode.run | runPrintMode
```

`PI_TIMING=1` 会打印每一步耗时（`core/timings.ts`）。RPC 模式在后台刷新远程模型目录（15 秒超时），交互模式在 TUI 初始化后刷新。

### 2.3 一次运行（run）与回合（turn）

```mermaid
sequenceDiagram
    participant U as 用户/宿主
    participant S as AgentSession
    participant E as ExtensionRunner
    participant L as agentLoop
    participant P as pi-ai Provider
    participant T as Tool
    U->>S: prompt(text)
    S->>E: input → 展开 /skill: 与模板 → before_agent_start
    S->>L: agent_start
    loop 每个 turn
        L->>S: prepareNextTurn（阈值压缩、提示词段 diff）
        L->>S: prepareRequest（权威投影、虚拟模型路由）
        L->>E: context / context_with_system / before_provider_*
        L->>P: streamSimple(model, transcript)
        P-->>L: 事件流 → AssistantMessage
        alt 有工具调用
            L->>E: tool_call（可阻止/改参）
            L->>T: execute（默认并行）
            L->>E: tool_result（可改结果）
        end
        L->>S: finishTurn → turn_end（扩展可请求继续）
    end
    L->>S: agent_end
    S->>S: 重试 / 溢出恢复 / 排队消息 → 可能再次 agent_start
    S->>E: agent_before_settle → agent_settled
```

要点：

- 一个 **turn** = 一次模型请求 + 执行该回复中的所有工具调用；**run** = 从输入到最终回答的若干 turn。
- **steering**（运行中插话）在当前 assistant 回合的工具批次之后注入；**follow-up** 在 agent 本该结束时注入。两者默认 `one-at-a-time`。
- `stopReason: "length"` 且带工具调用时，**所有工具调用都不执行**，统一返回“参数可能被截断，请重新发起”的错误结果（`failToolCallsFromTruncatedMessage`）。
- `agent_end` 不代表空闲；真正空闲用 `agent_settled`。

### 2.4 会话持久化

- 位置：`~/.pi/agent/sessions/--<cwd 转义>--/<timestamp>_<uuid>.jsonl`；
- 版本 v3；首行 `session` header，之后每行一个 entry，`id`/`parentId` 构成树；
- entry 类型：`message`、`model_change`、`thinking_level_change`、`usage`、`compaction`、`context_edit`、`branch_summary`、`custom`、`custom_message`、`label`、`session_info`；
- 系统提示词与工具集**也作为 `role: "system"` 的 message 写入**，后续变化是按 section 名打补丁 + `toolsAdded/toolsRemoved`，回放即得当前状态。

---

## 3. 核心概念速查

| 概念 | 一句话 | 代码位置 |
| --- | --- | --- |
| `AgentMessage` | 可扩展消息联合：LLM 三种角色 + `system` + 应用自定义（通过声明合并） | `agent/src/types.ts` |
| `convertToLlm` | 把 `AgentMessage[]` 转为 LLM 可接受的 `Message[]`（过滤 UI 消息、转换自定义类型） | `coding-agent/src/core/messages.ts` |
| Session projection | 从当前叶子回溯 → 应用最新 compaction → 应用 `context_edit` → 得到模型可见消息 | `session-manager.ts` |
| Compaction | 摘要旧消息，追加 `compaction` entry，记录 `firstKeptEntryId` | `core/compaction/compaction.ts` |
| Branch summary | `/tree` 切换分支时摘要被放弃分支 | `core/compaction/branch-summarization.ts` |
| Context edit | 追加式编辑：省略或替换某条历史在后续上下文中的内容 | `session-manager.ts` |
| Extension | 进程内 TS 模块，`export default (pi: ExtensionAPI) => {...}` | `core/extensions/` |
| Skill | `SKILL.md` 目录；系统提示里只列名称/描述/路径，正文按需 `read` | `core/skills.ts` |
| Prompt template | `/name` 展开为消息文本的 Markdown 模板 | `core/prompt-templates.ts` |
| Pi Package | 打包扩展/技能/模板/主题，经 npm/git/本地分发 | `core/package-manager.ts` |
| Tool exposure | `direct` / `model-only` / `codemode` / `deferred` / `hidden` | `docs/extensions.md#tool-exposure` |
| Codemode | 模型写 JS 脚本在 QuickJS 里编排其他工具，只有输出回到上下文 | `extensions/codemode/` |
| Virtual model | 扩展注册的“路由模型”，每次请求选择物理模型 | `core/virtual-models.ts` |
| Project trust | 决定是否加载 `.pi/` 下的设置、扩展、MCP、技能等 | `core/project-trust.ts`、`trust-manager.ts` |
| Radius | earendil 自营模型网关（`radius.pi.dev`），首选 Provider 之一；也承载 `/share`、`/bug` 上传 | `core/radius.ts` |

---

## 4. 本地开发

### 4.1 首次搭建

```bash
cd /home/gem/opencode-workspace/pi
npm install --ignore-scripts   # 不跑依赖生命周期脚本
npm run build                  # 刷新模型数据后按依赖顺序构建
./pi-test.sh                   # 从源码运行 pi（可在任意目录）
```

要求 Node ≥ 22.19。离线构建：`npm run build:offline`（使用已有模型数据）。

### 4.2 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run check` | biome 格式化 + 固定版本检查 + 运行时依赖检查 + TS 相对导入检查 + 入口图检查 + install-lock 检查 + `tsc --noEmit` + 浏览器冒烟。**代码改动后必跑，不跑测试** |
| `./test.sh` | 跑 `packages/*` 的非 e2e 测试（不要直接跑全量 vitest，有 env 变量时会触发真实 e2e） |
| `node "$(git rev-parse --show-toplevel)/node_modules/vitest/dist/cli.js" --run test/x.test.ts` | 单个 vitest 测试 |
| `npm run generate:models` | 重新生成模型目录（不要手改 `models.generated.ts`） |
| `npm run release:local -- --out /tmp/pi-local-release --force` | 本地打包发布物冒烟 |
| `npm run profile:tui` / `profile:rpc` | 启动性能剖析 |
| `cd apps/p2 && npm run check` | p2 不在根检查里，需单独跑 |

### 4.3 代码规范要点（`AGENTS.md`）

- 只用“可擦除”的 TS 语法（Node strip-only 模式）：不用 `enum`、`namespace`、参数属性、`import =`；
- 不用内联动态导入（`await import()`、`import("pkg").Type`）；
- 不对 TS 已保证的类型做运行时检查，只在信任边界（wire 输入、schema 校验参数）验证；
- 快捷键不得硬编码，加入 `DEFAULT_EDITOR_KEYBINDINGS` / `DEFAULT_APP_KEYBINDINGS`；
- `coding-agent` 中解析包资源必须走 `src/config.ts` 的 helper（兼容源码、npm 安装、单文件二进制三种形态）；
- 依赖精确版本、`.npmrc` 设 `min-release-age=2`、lockfile 改动需 `PI_ALLOW_LOCKFILE_CHANGE=1`；
- **Git 多会话安全**：同一 cwd 可能有多个 pi 会话并行改文件——只 `git add <自己的文件>`，禁止 `git add -A`、`git reset --hard`、`git stash`、`git checkout .`；
- Chord v2 有单独的、非常严格的代码风格（一文件一概念、每个导出一行注释、`WeakMap` 缓存需 GC 测试等）。

---

## 5. 推荐阅读路径

| 天 | 目标 | 阅读 |
| --- | --- | --- |
| 第 1 天 | 用起来 | `README.md` → `docs/quickstart.md` → `docs/usage.md` → `docs/how-pi-works.md` → `docs/cli.md`；用 `/session`、`/tree`、`/compact` 感受会话树 |
| 第 2 天 | 内核 | `packages/agent/README.md` → `agent/src/agent-loop.ts`（952 行，全读）→ `packages/ai/README.md` 的 Providers/Tools/System Messages/Cross-Provider Handoffs |
| 第 3 天 | 会话与上下文 | `docs/session-format.md` → `docs/compaction.md` → `core/session-manager.ts` → `core/agent-session.ts` 的 `_installAgent*` 系列方法 |
| 第 4 天 | 扩展面 | `docs/extensions.md`（Events、Custom Tools、Tool Exposure 三节）→ `examples/extensions/`（`permission-gate.ts`、`plan-mode/`、`subagent/`、`custom-compaction.ts`、`jev-router.ts`）→ `docs/mcp.md`、`docs/codemode.md` |
| 第 5 天 | 新运行时（可选） | `packages/durable/README.md` → `packages/chord/README.md` → `apps/p3/docs/overview.md` |

---

## 6. 配置与目录速查

| 路径 | 内容 |
| --- | --- |
| `~/.pi/agent/settings.json` | 用户设置（`$schema: https://pi.dev/schemas/settings.schema.json`） |
| `<project>/.pi/settings.json` | 项目设置（需项目信任；覆盖用户设置，资源列表合并） |
| `~/.pi/agent/auth.json` | 凭据（0600，目录 0700，`proper-lockfile` 加锁） |
| `~/.pi/agent/models.json` | 自定义 Provider/模型/覆盖 |
| `~/.pi/agent/mcp.json`、`.pi/mcp.json` | MCP 服务器；`mcp-auth.json` 存 OAuth token；`mcp.log` 日志（5MB 轮转） |
| `~/.pi/agent/trust.json` | 项目信任决定 |
| `~/.pi/agent/sessions/` | 会话 JSONL |
| `~/.pi/agent/extensions/`、`skills/`、`prompts/`、`themes/` | 全局资源；项目级对应 `.pi/` 子目录 |
| `~/.pi/agent/SYSTEM.md` / `APPEND_SYSTEM.md` | 替换 / 追加系统提示词（项目级 `.pi/` 同名文件优先） |
| `AGENTS.override.md` / `AGENTS.md` / `CLAUDE.md` | 上下文文件：全局一份 + 从 cwd 向上每级目录一份；**不受项目信任控制** |
| `~/.pi/agent/crashes.json` | 最近 5 条、7 天内崩溃记录 |

环境变量：`PI_CODING_AGENT_DIR`、`PI_OFFLINE`、`PI_TELEMETRY`、`PI_CACHE_RETENTION=long`、`PI_CODEMODE_MAX_WORKERS`、`PI_TIMING=1` 等（见 `docs/environment-variables.md`）。

---

## 7. 新人常见坑

1. **没有审批**：默认工具直接执行，`bash` 无默认超时。需要护栏就装 `permission-gate.ts` / `protected-paths.ts` 类扩展，或者整体容器化。
2. **上下文文件不受信任控制**：`AGENTS.md`/`CLAUDE.md` 在拒绝信任时仍会加载，是天然的提示词注入入口。
3. **`agent_end` ≠ 空闲**：重试、溢出恢复、排队消息会再次启动 run；扩展要用 `agent_settled`。
4. **不要直接改 `session.agent.state.messages`**：`SessionManager` 才是权威上下文；每次请求都会从投影重建。
5. **`--tools` 不会去掉 MCP 工具**，除非某个条目以 `mcp__` 开头；要禁用用 `--exclude-tools 'mcp__*'` 或 `--no-mcp`。
6. **扩展里不要把 `pi-ai`/`pi-agent-core`/`pi-coding-agent`/`pi-tui`/`typebox` 放进 `dependencies`**：它们由宿主提供，物理副本会造成重复类与注册表。
7. **项目 `sessionDir` 在信任判定前就被读取**——信任不是完整的启动边界。
8. **`models.generated.ts` 不能手改**；改 `packages/ai/catalog/` 后重新生成。目录变更要兼容已发布客户端（pi.dev 会把新目录推给旧版本）。
9. **全量 vitest 会触发 e2e**（检测到 API key 环境变量时），用 `./test.sh`。

---

## 8. 与 oh-my-pi（omp）的对照

omp 是 pi 的增强分支（同目录 `doc/omp` 已有系列文档）。对照能帮助理解 pi 的“极简”到底省掉了什么：

| 维度 | pi | omp |
| --- | --- | --- |
| 定位 | 最小内核，功能靠扩展 | 内置大量能力（子 agent、计划模式、记忆、TTSR、审批…） |
| 运行时 | Node ≥ 22.19（亦有 Bun 单文件二进制） | Bun + Rust N-API |
| 内置工具 | 4 个默认（共 8 个内置 + `codemode`、`tool_search`） | 数十个，含 `task`、`browser`、`eval`、`lsp` 等 |
| 权限 | 无；靠扩展 `tool_call` 拦截或外部沙箱 | 应用层审批四种模式（默认 yolo） |
| 压缩 | 单一 LLM 摘要 + 分支摘要 + context_edit 省略 | 五种方法链 + 推测式压缩 |
| 多智能体 | 内核无；示例扩展 `subagent/`（子进程）、Durable 子会话、p2 `tools.agent` | 内置 `task` 委派、隔离工作区、IRC |
| 记忆 | 无内置 | 五种记忆后端 |
| 模型路由 | 虚拟模型（扩展注册的路由函数）+ classifier 模型 | 模型角色 + fallback 链 + judge |

pi 的设计哲学是：**内核只保证“可组合的钩子 + 可追溯的会话树 + 缓存友好的上下文”，其余交给扩展生态**。阅读其余 12 篇专题时可以一直带着这个视角。
