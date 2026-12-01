# oh-my-pi（omp）项目 Onboarding 指南

> 项目路径：`/home/gem/opencode-workspace/oh-my-pi`（快照 `b279532036`，2026-11-18，monorepo 版本 `18.22.2`，约 4 万次提交）
> 系列文档：本指南 + 12 篇专题（上下文 / 工具 / 模型调用 / 路由 / 缓存与记忆 / 技能 / 插件 / 可观测 / 多智能体 / 发布与运行时 / 权限 / 治理与安全），索引见 `2026-11-18-oh-my-pi系列文档索引.md`
> 配套图解：`2026-11-18-oh-my-pi架构图解.html`
> 文中路径默认相对仓库根目录；`coding-agent/` 为 `packages/coding-agent/src/` 的简写，`agent/` 为 `packages/agent/src/`，`ai/` 为 `packages/ai/src/`

---

## 0. 一句话认识 omp

omp 是 Stencil Labs 基于 Mario Zechner 的 **Pi（pi-mono）** 派生出来的终端优先编程智能体。它在 Pi 的“极简内核”之上补齐了 IDE 级能力：

- **工具层**：31 个内置工具（hashline 编辑、LSP、DAP 调试、AST 检索与改写、浏览器、桌面控制等），绝大多数热路径用约 8 万行 Rust 原生实现（进程内 ripgrep / glob / bash 5.3 引擎，不走 fork/exec）；
- **模型层**：60+ 提供商、上千模型，通过 KDL 规则树统一描述模型差异；
- **会话层**：JSONL 树形会话、五种压缩方法、TTSR 流式规则、advisor 第二模型审阅；
- **协作层**：带类型结果的子智能体（`task`）、IRC 互发消息、Agent Hub、`/collab` 实时共享、vibe 导演模式；
- **入口**：交互 TUI、`omp -p` 单次、Node SDK、`--mode rpc` 与 `omp acp`（Zed 等编辑器）。

技术栈：**TypeScript on Bun（≥ 1.4.4）** + **Rust（N-API 原生插件）**，Bazel 构建原生部分，Nix flake 可复现开发环境，MIT 许可。

---

## 1. 仓库地图

### 1.1 顶层目录

| 目录 | 作用 |
| --- | --- |
| `packages/` | TypeScript 工作区（Bun workspaces），主体代码 |
| `crates/` | Rust crate：`natives`（N-API 聚合层）、`shell`（bash 引擎）、`xfs`（并行遍历/缓存/搜索）、`ast`、`iso`（工作区隔离）、`edit`、`builtins`（进程内命令）、`voice`、`vcs`、`vfs` 等 |
| `docs/` | **权威设计文档**（约 3 万行），被 `omp://` 内部文档面索引。读源码前先读这里 |
| `python/robomp/` | 自托管 GitHub 分诊机器人，驱动 `omp --mode rpc` |
| `sdk/` | Go / Python / Rust 的 RPC 客户端 SDK |
| `scripts/` | 发布、CI、安装脚本（`install.sh` / `install.ps1`）、会话统计分析 |
| `bazel/`、`MODULE.bazel`、`BUILD.bazel` | 原生插件的 Bazel 构建 |
| `flake.nix`、`nix/` | Nix 包、overlay、NixOS / Home Manager 模块 |
| `.omp/` | 仓库自用的 omp 配置：commands（release、triage…）、skills、tools |
| `AGENTS.md` | 仓库开发规范（对人和 agent 都生效，必读） |

### 1.2 TypeScript 包

| 包 | npm 名 | 职责 | 规模（TS 行数） |
| --- | --- | --- | --- |
| `packages/coding-agent` | `@oh-my-pi/pi-coding-agent` | **主 CLI 与 SDK**，绝大多数业务逻辑 | ~128 万（含测试） |
| `packages/ai` | `@oh-my-pi/pi-ai` | 多提供商 LLM 客户端：流式统一、鉴权、凭据轮换、方言、判定（judgment） | ~36 万 |
| `packages/tui` | `@oh-my-pi/pi-tui` | 差分渲染终端 UI 库 | ~32 万 |
| `packages/catalog` | `@oh-my-pi/pi-catalog` | 模型目录：`models.json`、KDL 兼容规则、提供商描述符 | ~9 万 |
| `packages/agent` | `@oh-my-pi/pi-agent-core` | **Agent 运行时内核**：agent loop、工具调度、压缩引擎、OTel | ~5.2 万 |
| `packages/utils` | `@oh-my-pi/pi-utils` | logger、流、临时文件、env、worker host | ~5.7 万 |
| `packages/stats` | `@oh-my-pi/omp-stats` | 本地可观测面板 `omp stats` | ~4 万 |
| `packages/mnemopi` | `@oh-my-pi/pi-mnemopi` | 本地 SQLite 记忆引擎 | ~3.5 万 |
| `packages/omptype` | `@oh-my-pi/omptype` | ArkType 兼容 schema 校验（惰性 JIT） | ~2.8 万 |
| `packages/natives` | `@oh-my-pi/pi-natives` | Rust 原生插件的 JS 绑定与加载器 | ~1.1 万 |
| `packages/snapcompact` | `@oh-my-pi/snapcompact` | 把历史渲染成位图帧的压缩方案 | ~0.5 万 |
| `packages/collab-web`、`wire` | | `/collab` 浏览器客户端、中继、协议 | |
| `packages/metaharness`、`typescript-edit-benchmark` | | 基准测试与编辑评测 | |
| `packages/browser-relay` | | 让 eval 浏览器 API 驱动用户现有 Chrome 标签页的扩展 | |

**依赖方向**（从底到上）：`utils` / `omptype` / `natives` → `catalog` → `ai` → `agent` → `tui` → `coding-agent`。`AGENTS.md` 约定：catalog 的“值”必须从 `@oh-my-pi/pi-catalog/<module>` 导入，`pi-ai` 只再导出类型。

### 1.3 `coding-agent/` 源码分区

| 目录 | 职责 | 对应专题 |
| --- | --- | --- |
| `cli.ts`、`main.ts`、`sdk.ts`、`cli/`、`commands/` | 启动、参数、子命令、会话装配 | 发布与运行时 |
| `modes/` | 交互 TUI、print、RPC、ACP | 发布与运行时 |
| `session/` | `AgentSession`（1.6 万行）、JSONL 会话树、压缩维护、重试、缓存预热 | 上下文、模型调用 |
| `tools/` | 内置工具实现、审批、输出截断 | 工具调用、权限 |
| `config/`、`registry/`、`secrets/` | 设置、模型注册表、密钥混淆 | 模型路由、安全 |
| `task/`、`thread/`、`irc/`、`vibe/`、`collab/`、`advisor/` | 子智能体、worker 线程、IRC、导演模式、共享、审阅 | 多智能体 |
| `extensibility/`、`capability/`、`discovery/`、`mcp/` | 扩展、钩子、技能、插件、能力发现、MCP | 插件、技能 |
| `memories/`、`memory-backend/`、`mnemopi/`、`hindsight/`、`autolearn/` | 记忆后端与自动学习 | 缓存与记忆 |
| `internal-urls/` | `agent://`、`skill://`、`local://`、`xd://` 等 16+ 种内部协议 | 工具调用 |
| `judgment/`、`auto-thinking/`、`auto-parallel/`、`auto-prewalk/`、`tiny/` | 判定模型、自动思考强度、自动并行、自动 prewalk | 任务路由 |
| `telemetry-*.ts`、`stats/`、`debug/` | OTel 导出、活动统计、调试报告 | 可观测 |
| `security/` | `security_scan` 原生安全审查 | 治理与安全 |
| `prompts/` | **所有提示词都是静态 `.md`**（Handlebars 渲染），judge 问题是 JSON | 全部 |

---

## 2. 核心架构

### 2.1 分层

```mermaid
flowchart TB
    subgraph Entry[入口层]
        TUI[交互 TUI<br/>InteractiveMode]
        Print[print 模式<br/>omp -p]
        RPC[RPC 模式<br/>--mode rpc]
        ACP[ACP<br/>omp acp]
        SDK[Node SDK<br/>createAgentSession]
    end
    subgraph Session[会话层 coding-agent/session]
        AS[AgentSession<br/>持久化/重试/压缩/TTSR/advisor]
        SM[SessionManager<br/>JSONL 树 + blob + artifact]
        MAINT[SessionMaintenance<br/>压缩方法链]
    end
    subgraph Core[内核 pi-agent-core]
        AG[Agent]
        LOOP[agentLoop<br/>流式 + 工具调度]
        CMP[compaction 引擎]
        OTEL[telemetry]
    end
    subgraph AI[模型层 pi-ai + pi-catalog]
        SS[streamSimple]
        PROV[providers/*<br/>Anthropic/OpenAI/Gemini/Bedrock...]
        AUTH[auth cascade<br/>凭据池/轮换]
        KDL[KDL 兼容规则]
    end
    subgraph Ext[扩展层]
        TOOLS[内置工具]
        EXT[extensions/hooks]
        MCP[MCP]
        SK[skills/rules]
    end
    NAT[Rust natives<br/>grep/shell/ast/iso/xfs]
    Entry --> AS
    AS --> AG --> LOOP
    LOOP --> SS --> PROV
    SS --> AUTH
    PROV --> KDL
    LOOP --> TOOLS
    TOOLS --> NAT
    EXT --> AS
    MCP --> TOOLS
    SK --> AS
    AS --> SM
    AS --> MAINT --> CMP
    LOOP --> OTEL
```

### 2.2 启动流程（`packages/coding-agent/DEVELOPMENT.md`）

```text
process argv
   │
   ▼
src/cli.ts (runCli)            ── worker-host 分发（__omp_worker_*）+ Bun 版本守卫 + argv 规范化
   │  默认子命令：launch
   ▼
src/commands/* (+ src/cli/)    ── 各子命令适配
   │
   ▼
src/main.ts (runRootCommand)   ── 主题 / 设置 / 模型注册表 / 会话选项
   │
   ▼
createAgentSession(...)        ── src/sdk.ts → AgentSession
   │
   ├── InteractiveMode   (src/modes/，TUI 事件循环)
   ├── runPrintMode      (单次 text/json)
   └── runRpcMode        (JSONL stdin/stdout 服务)
```

`cli.ts` 同时是 **worker host**：所有 worker（stats 同步、tab、JS eval、tiny 推理、子智能体线程）都通过隐藏的 `__omp_worker_<name>` argv 重新进入同一个入口，因此编译后的单文件二进制也能正常拉起 worker（历史上 `with { type: "file" }` 导致 worker 在编译产物里静默崩溃，见 issue #1011/#1027/#1150）。

### 2.3 一个回合（turn）的生命周期

```mermaid
sequenceDiagram
    participant U as 用户/宿主
    participant AS as AgentSession
    participant L as agentLoop
    participant P as pi-ai streamSimple
    participant T as 工具
    U->>AS: prompt / steer / followUp
    AS->>AS: input 钩子 → 斜杠命令/技能展开 → magic keyword → before_agent_start
    AS->>L: agent.prompt()
    loop 直到没有工具调用且队列为空
        L->>L: 取 steering 队列、pre-model gate、可能的 mid-turn 压缩
        L->>P: 构造 Context（system 块 + messages + tools）
        P-->>L: start / text_* / thinking_* / toolcall_* / done|error
        L->>L: 流式中准备工具调用（校验 + beforeToolCall），可推测执行
        L->>T: 按 shared/exclusive 调度执行
        T-->>L: AgentToolResult（截断/溢出到 local://）
        L->>AS: turn_end 事件
    end
    L-->>AS: agent_end
    AS->>AS: 重试分类 → 上下文提升 → 压缩维护 → advisor/记忆 → 持久化
```

关键点：

- **内核与产品分离**：`pi-agent-core` 只认识 `AgentMessage`、`AgentTool`、`AgentLoopConfig` 这些抽象；会话持久化、审批、TTSR、压缩策略选择都在 `coding-agent/session/agent-session.ts` 通过回调/事件注入。
- **所有消息在边界才转换**：agent loop 全程使用 `AgentMessage`，只在调用 LLM 前 `convertToLlm()` 变成 provider 消息（`agent/agent-loop.ts` 文件头注释）。
- **Steering / Follow-up 双队列**：用户在模型运行时输入的内容默认进入 steer 队列，在下一个工具批次边界注入；`Ctrl+Enter` 进入 follow-up 队列，在本轮结束后执行。

### 2.4 会话持久化

- 会话文件：`~/.omp/agent/sessions/<编码后的 cwd>/<timestamp>_<sessionId>.jsonl`，条目带 `id/parentId`，构成**树**（`/tree` 可在分支间跳转）。
- 大对象外置：图片等走全局内容寻址 blob（`~/.omp/agent/blobs/<sha256>`）；工具大输出、子智能体输出走会话级 artifact 目录（`local://N.log`、`agent://<id>`）。
- `buildSessionContext()`（`coding-agent/session/session-context.ts`）从叶子节点回溯重建 LLM 上下文，处理压缩边界、分支摘要、自定义消息。

---

## 3. 核心概念速查

| 概念 | 一句话 | 入口 |
| --- | --- | --- |
| **AgentSession** | 产品级会话对象，粘合一切 | `coding-agent/session/agent-session.ts` |
| **Agent / agentLoop** | 内核循环：流式采样 → 工具批次 → 循环 | `agent/agent.ts`、`agent/agent-loop.ts` |
| **AgentTool** | 工具契约：schema、`approval` 层级、`concurrency`、`interruptible`、`loadMode`、`speculation` | `agent/types.ts` |
| **xd:// 设备** | 不常用工具不进 schema，挂到 `xd://<tool>`，用 `write` 调用，节省上下文 | `coding-agent/tools/xdev.ts` |
| **内部 URL** | `agent://`、`skill://`、`memory://`、`local://`、`pr://`、`conflict://`、`history://`… 被 read/grep/write 透明解析 | `coding-agent/internal-urls/` |
| **模型角色** | `default/smol/slow/plan/commit/vision/task/advisor/tiny/memory/judge/web/image…` | `config/model-resolver.ts` |
| **KDL 规则树** | 所有“模型/提供商差异”唯一出处，禁止在 TS 里写 `id.includes("claude")` | `packages/catalog/src/compat/rules/` |
| **压缩方法链** | `remote → snapcompact → handoff → shake → soft` | `session/compaction-methods.ts` |
| **TTSR** | 流式规则：正则/AST 命中时中断输出，注入规则后重试 | `session/ttsr-coordinator.ts` |
| **Advisor** | 第二个模型旁路审阅每一回合并插入意见 | `advisor/` |
| **task / yield** | 子智能体派发；子智能体必须通过隐藏的 `yield` 工具交付结构化结果 | `task/`、`tools/yield.ts` |
| **Capability / Discovery** | 统一从 `.omp`、`.claude`、`.codex`、`.cursor`… 发现规则、技能、MCP、钩子 | `capability/`、`discovery/` |
| **Judge 角色** | 便宜/本地的判定模型，为自动思考强度、自动并行、自动 prewalk 等做分类 | `judgment/` |

---

## 4. 本地开发

### 4.1 首次搭建

```sh
cd /home/gem/opencode-workspace/oh-my-pi
bun setup          # 安装工作区依赖 + 构建 @oh-my-pi/pi-natives 原生插件
bun dev            # 以源码方式运行 omp（等价 bun --cwd=packages/coding-agent src/cli.ts）
bun dev -- --version   # 非交互冒烟
```

Nix 用户：`nix develop && bun setup && bun dev`。修改 Rust crate 或 `packages/natives` 后需 `bun run build:native`。

### 4.2 常用命令（根目录）

| 任务 | 命令 | 说明 |
| --- | --- | --- |
| 类型检查 + lint（门禁） | `bun run check` | 永远不要用 `tsc`；TS 用 `bun check`，Rust 半边只在分支改了 Rust 时运行 |
| TS 测试 | `bun run test` / `bun run test:ts` | 分桶执行（`scripts/ci-test-ts.ts`） |
| Rust 测试 | `bun run test:rs` | `cargo nextest` + doctest；**禁止直接 `cargo test`** |
| 格式化 / 自动修复 | `bun run fmt`、`bun run fix` | oxlint + oxfmt |
| 重新生成模型规则 | `bun run gen:compat`、`bun run gen:models` | 生成物（`rules.json`、`models.json`）禁止手改 |
| 本地统计面板 | `bun run stats` | 等价 `omp stats` |
| 发布 | `bun run release` | 版本、CHANGELOG、tag、推送，CI 完成发布 |

### 4.3 代码规范要点（`AGENTS.md`）

1. **Bun 优先**：文件用 `Bun.file/Bun.write`，进程用 `` $`cmd` ``，睡眠 `Bun.sleep`，SQLite `bun:sqlite`；`node:fs/path/os` 用命名空间导入。
2. **提示词不得写在代码里**：放静态 `.md`，用 Handlebars 渲染，`import x from "./p.md" with { type: "text" }`。
3. **模型策略只能写在 KDL**：不准在 TS 里按模型名分支，只能用 `classifyModel()` 的结构化事实。
4. **类私有用 `#field`**，禁 `private/protected/public` 关键字（构造参数属性除外）；禁止 `any`、`ReturnType<>`、inline import。
5. **TUI/RPC 运行期禁止 `console.*`**，统一 `logger`（写到 `~/.omp/logs/omp.YYYY-MM-DD.log`）。
6. **渲染必须消毒**：`replaceTabs`、`truncateToWidth`、`shortenPath`、`PREVIEW_LIMITS`。
7. **先找中心工具函数再写 helper**：git/jj 只能走 `@oh-my-pi/pi-natives/vcs`。
8. **测试只测外部可观察契约**：禁止 source-grep 测试、禁止 `mock.module()`、禁止“代码跑了”式断言。
9. **CHANGELOG** 写在各包 `## [Unreleased]`，已发布段落不可改。

---

## 5. 推荐阅读路径

### 第 1 天：用起来 + 跑起来

1. `README.zh-CN.md`（功能全景）→ `bun setup && bun dev`，试 `/model`、`/compact`、`/tree`、`Alt+A`（Agent Hub）。
2. `packages/coding-agent/DEVELOPMENT.md`（源码地图）→ `AGENTS.md`（规范）。
3. `docs/settings.md` 的“Precedence”与“Merge rules”：配置分层是理解一切行为差异的前提。

### 第 2 天：内核

1. `agent/types.ts`：`AgentTool`、`AgentLoopConfig`、`AgentEvent`。
2. `agent/agent-loop.ts`：`runLoopBody`（外层 follow-up 循环、内层工具循环）、`prepareToolCallDispatch`、`executeToolCalls`。
3. `docs/provider-streaming-internals.md` + `ai/stream.ts`：统一事件流。

### 第 3 天：会话与上下文

1. `docs/session.md`、`docs/compaction.md`、`docs/non-compaction-retry-policy.md`。
2. `coding-agent/session/agent-session.ts` 中 `agent_end` 处理链；`session-maintenance.ts`。

### 第 4 天：扩展面

1. `docs/extensions.md`（事件全表）、`docs/skills.md`、`docs/marketplace.md`、`docs/mcp-runtime-lifecycle.md`。
2. 写一个最小扩展：`~/.omp/agent/extensions/hello.ts`，注册一个工具和一个 `tool_call` 拦截。

### 第 5 天：选一个专题深入

按需阅读本系列 12 篇专题文档。

---

## 6. 配置与目录速查

| 路径 | 内容 |
| --- | --- |
| `~/.omp/agent/config.yml` | 全局设置（`modelRoles`、`retry.*`、`compaction.*`、`tools.*`…） |
| `<repo>/.omp/config.yml` | 项目设置（数组整体替换，不拼接） |
| `~/.omp/agent/models.yml` | 自定义提供商/模型、`modelOverrides` |
| `~/.omp/agent/AGENTS.md`、`<repo>/.omp/AGENTS.md`、`RULES.md` | 上下文文件 / 粘性规则 |
| `~/.omp/agent/{extensions,hooks,tools,skills,agents,commands}/` | 用户级扩展物 |
| `~/.omp/agent/sessions/`、`blobs/`、`agent.db`、`models.db` | 会话、blob、凭据/存储、模型缓存 |
| `~/.omp/logs/` | 日志 |
| `~/.omp/stats.db` | 统计面板数据库 |

优先级（高 → 低）：CLI 运行时参数 > `--config` 覆盖文件 > 项目配置 > 全局配置 > 默认值；`omp --profile <name>` 切换到 `~/.omp/profiles/<name>/agent`。

---

## 7. 新人常见坑

| 现象 | 原因 / 处理 |
| --- | --- |
| 源码 checkout 后 `bun dev` 报原生模块找不到 | 没跑 `bun setup` 或 Rust 改动后没 `bun run build:native` |
| 修改 `models.json` 后被覆盖 | 生成物；改 KDL 规则或 `provider-models/descriptors.ts` 后 `bun run gen:models` |
| 新加的 worker 在编译二进制里不工作 | 必须在 `cli.ts` 分发表注册 `__omp_worker_<name>` 并保留 fallback 分支，用 `omp --smoke-test` 验证 |
| 渲染错乱 | 用了 `console.log`，或工具渲染没做 `replaceTabs/truncate` |
| 测试单跑通过、全量失败 | 修改了 `process.env`/`Bun.*` 未还原，或用了 `mock.module()` |
| 项目 `.omp/config.yml` 的数组配置“覆盖”了全局 | 设计如此：数组按层整体替换 |
| 默认审批模式是 `yolo` | 需要交互确认请设 `tools.approvalMode: always-ask` 或 `write`（见《权限》） |

---

## 8. 与 Codex 的对照（基于本目录已有 Codex 系列）

| 维度 | Codex（Rust） | omp（TS + Rust） |
| --- | --- | --- |
| 运行时 | 单 Rust 二进制 | Bun 运行 TS，热路径 N-API Rust 插件，`bun build --compile` 出单文件 |
| 模型 | 以 OpenAI Responses 为中心 | 60+ 提供商，KDL 规则统一差异，多方言 in-band 工具调用 |
| 沙箱 | OS 级沙箱（seatbelt/landlock） | **无 OS 沙箱**，依赖审批层级 + 受限目录 + 工作区隔离（iso）；默认 `yolo` |
| 压缩 | 远程/本地摘要 | 五种方法链（含位图 snapcompact、handoff、shake）+ 推测式异步压缩 |
| 多智能体 | collaboration 工具 | task + yield 结构化输出 + IRC + worker 线程 + 隔离 worktree |
| 扩展 | MCP、hooks、skills | 扩展（TS 模块）+ 钩子 + 自定义工具 + 技能 + marketplace + 8 种外部配置格式兼容 |
