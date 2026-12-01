# Codex 项目 Onboarding 指南（Agent 专家视角）

> 项目路径：`/home/gem/opencode-workspace/codex`
> 代码快照：`69231e119b`（2026-11-13，近 30 天约 1365 个提交，迭代非常活跃）
> 配套图表：同目录 `2026-11-13-Codex架构图解.html`（分层架构 / Agent 主循环 / 工具执行管线）

---

## 1. 一句话定位

**Codex CLI 是 OpenAI 开源的本地 Coding Agent**：用户在终端（TUI）、IDE、桌面 App 或 SDK 里下达任务，Codex 调用 OpenAI **Responses API** 驱动模型，模型通过工具调用（执行命令、打补丁、MCP、子 Agent……）在本机沙箱里完成编码工作。

规模：

| 指标 | 数值 |
| --- | --- |
| 主语言 | Rust（`codex-rs/`，工具链 `1.99.1`） |
| Cargo workspace 成员 | 169 个 crate |
| Rust 代码 | 约 6000 个 `.rs` 文件 / 235 万行（含测试） |
| 最大 crate | `core` 52.5 万行、`tui` 51.4 万行、`app-server` 21.8 万行 |
| 构建系统 | Cargo + `just` + Bazel（CI/发布）并存 |
| 其它语言 | `codex-cli/`（npm 包装器）、`sdk/typescript`、`sdk/python` |

---

## 2. 仓库顶层布局

```text
codex/
├── codex-rs/          # ★ 全部核心实现（Rust workspace）
├── codex-cli/         # npm 包 @openai/codex：bin/codex.js 只负责找到并启动原生二进制
├── sdk/typescript/    # @openai/codex-sdk：spawn `codex` CLI，用 JSONL 事件通信
├── sdk/python/        # Python SDK
├── docs/              # 用户文档（config / sandbox / skills / exec / agents_md 等）
├── scripts/           # 打包、发布、调试脚本
├── bazel/ MODULE.bazel defs.bzl   # Bazel 构建
├── justfile           # 开发命令入口（工作目录默认 codex-rs）
└── third_party/ patches/ tools/
```

---

## 3. 分层架构（最重要的一张图）

```mermaid
flowchart TB
  subgraph FE[前端 / 入口]
    TUI[tui<br/>ratatui 交互界面]
    EXEC[exec<br/>codex exec 非交互]
    IDE[IDE 插件 / 桌面 App / 移动端]
    SDK[TS / Python SDK]
  end
  CLI[cli<br/>clap 多子命令入口 codex ...]
  ASC[app-server-client<br/>进程内 typed 通道]
  AS[app-server<br/>JSON-RPC v2: thread/* turn/* item/*]
  DAEMON[app-server-daemon<br/>远程/常驻模式]
  subgraph CORE[codex-core：Agent 引擎]
    TM[ThreadManager]
    SESS[Session<br/>submission_loop Op→处理]
    TURN[run_turn 主循环]
    TOOLS[tools: router / registry / orchestrator]
    CTX[context_manager + compaction]
  end
  subgraph EXECL[执行与安全]
    UE[unified_exec PTY 进程]
    ES[exec-server 远程执行]
    SB[sandboxing: Seatbelt / bwrap+Landlock / Windows]
    EP[execpolicy + guardian 审查]
    NP[network-proxy]
  end
  subgraph EXT[扩展]
    MCP[codex-mcp / rmcp-client]
    SK[skills / plugins / hooks]
    EXTS[ext/*：memories, web-search, goal, guardian...]
  end
  API[codex-api + codex-client<br/>Responses API: WebSocket / SSE]
  STORE[thread-store + rollout JSONL + state SQLite]

  CLI --> TUI & EXEC
  TUI & EXEC --> ASC --> AS
  IDE --> AS
  IDE --> DAEMON --> AS
  SDK --> EXEC
  AS --> TM --> SESS --> TURN
  TURN --> TOOLS --> UE & MCP
  UE --> SB
  UE -.-> ES
  TOOLS --> EP
  TURN --> CTX
  TURN --> API
  SESS --> STORE
  AS --> EXTS
```

关键认知：

1. **TUI 和 exec 不直接依赖 core 的业务 API**，而是通过 `app-server-client` 起一个**进程内 app-server**（typed channel，免 JSON 序列化）。IDE/桌面 App 则通过 stdio/WebSocket 连接同一套 app-server JSON-RPC 协议。→ **app-server 是唯一“产品级 API 面”**。
2. `codex-core` 是 Agent 引擎；`codex-protocol` 定义内部 `Op`（提交队列 SQ）/ `EventMsg`（事件队列 EQ）类型；`app-server-protocol` 定义对外 v2 JSON-RPC（`thread/start`、`turn/start`、`item/started`、`item/commandExecution/requestApproval` 等）。
3. 扩展（`ext/*`）在 `app-server/src/extensions.rs` 中统一 `install(&mut builder)` 注册，core 只依赖 `ext/extension-api` 的 trait。

---

## 4. 核心概念与术语

| 概念 | 代码位置 | 含义 |
| --- | --- | --- |
| Thread | `core/src/codex_thread.rs`、`thread_manager.rs` | 一个会话（对应一个 rollout 文件），可 resume / fork / archive |
| Session | `core/src/session/session.rs` | Thread 的运行时上下文；**同一时间至多 1 个 Task** |
| Op / Event | `protocol/src/protocol.rs` | UI→Core 的提交（`Op::TurnInput`、`Op::Interrupt`、`Op::ExecApproval`…）；Core→UI 的事件（`EventMsg`） |
| submission_loop | `core/src/session/handlers.rs:520` | 消费 Op 的主循环，按类型分发 |
| Task | `core/src/tasks/`（`SessionTask` trait） | 一次用户输入引发的工作单元：`RegularTask` / `ReviewTask` / `CompactTask` / `UserShellTask` |
| Turn | `core/src/session/turn.rs::run_turn` | 一个 Task 内的“采样→执行工具→再采样”循环 |
| Step / StepContext | `session/step_context.rs` | 每次采样请求前捕获的一致视图（工具集、环境、模型设置） |
| TurnContext | `session/turn_context.rs` | 本轮配置：模型、cwd、沙箱策略、审批策略等 |
| Item | `protocol` 的 `ResponseItem` / `TurnItem` | 消息、推理、工具调用、工具输出等历史条目 |

> 注：`codex-rs/docs/protocol_v1.md` 里的 Task/Turn 术语是早期版本；当前代码里用户可见层面一次用户输入统称 “turn”，内部仍有 Task 抽象。

---

## 5. Agent 主循环（核心中的核心）

调用链：

```text
Op::TurnInput
 └─ submission_loop (session/handlers.rs)
     └─ spawn RegularTask::run (tasks/regular.rs)
         └─ run_turn (session/turn.rs:218)                 ← 外层循环：直到模型不再需要 follow-up
             ├─ 预采样压缩 run_pre_sampling_compact
             ├─ 解析 @mention 的 MCP / 插件 / skill，注入上下文
             ├─ 运行 UserPromptSubmit 等 hooks，把输入写入历史
             └─ loop {
                  ├─ 拉取 pending input（用户中途 steer 的消息）
                  ├─ capture_step_context（工具集 + 环境快照）
                  ├─ run_sampling_request (turn.rs:1894)       ← 带重试
                  │    └─ try_run_sampling_request (turn.rs:2896)
                  │         ├─ client_session.stream(prompt)  → ResponseEvent 流
                  │         ├─ OutputTextDelta / Reasoning*   → 流式事件推给 UI
                  │         ├─ OutputItemDone(item)
                  │         │    └─ handle_output_item_done (stream_events_utils.rs:351)
                  │         │         ├─ 是工具调用 → ToolCallRuntime.handle_tool_call → in_flight 队列
                  │         │         └─ 是消息    → 记录为 TurnItem
                  │         └─ Completed → drain_in_flight 等待全部工具完成
                  ├─ needs_follow_up = 有工具调用 || 有 pending input
                  ├─ token 超限 → run_auto_compact（MidTurn）后 continue
                  ├─ !needs_follow_up → 运行 Stop hooks（可阻止结束并追加提示）→ 可选 PostTurn 压缩 → break
                  └─ continue
                }
```

`run_turn` 文档注释原话概括了本质：**每次采样，模型要么请求工具调用，要么给出助手消息；请求了工具就执行并把结果送回下一次采样；只给消息就结束本轮。** 这就是经典的 ReAct / tool-use loop，Codex 在其上叠加了大量工程化能力：

- **流式 + 工具并发**：工具在 `OutputItemDone` 时立即派发（不等整个 response 结束），结果放入 `FuturesOrdered` 保序收集。
- **Steer（中途插话）**：用户在模型运行时输入的消息进入 `input_queue`，下一次循环前被 drain 进历史。
- **Hooks**：`PreToolUse / PostToolUse / UserPromptSubmit / Stop / PreCompact / SessionStart / PreModelRequest …`（`protocol.rs:1828`），Stop hook 可以 block 并让 Agent 继续工作。
- **三阶段压缩**：PreTurn / MidTurn / PostTurn，另有异步后台压缩（`session/async_compaction.rs`）。

---

## 6. 工具系统

### 6.1 组成

| 组件 | 文件 | 职责 |
| --- | --- | --- |
| spec_plan | `core/src/tools/spec_plan.rs` | 根据模型能力、feature flag、MCP、扩展，规划本步可见工具集 |
| registry | `tools/registry.rs` | 工具名 → 执行器；记录是否支持并行、暴露方式 |
| router | `tools/router.rs` | 把 `ResponseItem` 解析成 `ToolCall` 并路由 |
| parallel | `tools/parallel.rs` | `ToolCallRuntime`：用 `RwLock<()>` 控制并发——支持并行的工具拿读锁，其余拿写锁（串行） |
| orchestrator | `tools/orchestrator.rs` | **审批 → 选沙箱 → 首次执行 → 沙箱拒绝时按策略升级重试** |
| handlers | `tools/handlers/*` | 具体工具实现 |
| runtimes | `tools/runtimes/*` | 需要沙箱的工具（unified_exec、apply_patch）的执行体 |
| codex-tools crate | `codex-rs/tools` | 正在从 core 抽离的共享工具模型（`ToolSpec`、`ToolExecutor`…） |

### 6.2 内置工具（模型可见名）

- 执行：`exec_command` / `write_stdin`（unified_exec，PTY 持久会话，可交互）、`shell_command`
- 编辑：`apply_patch`（自定义 patch 格式，`*** Begin Patch` … `*** End Patch`，见 `apply-patch/src/parser.rs`）
- 规划/交互：`update_plan`、`request_user_input`、`request_permissions`、`view_image`
- MCP：`mcp__<server>__<tool>`、`list_mcp_resources`、`read_mcp_resource`
- 多 Agent：`spawn_agent`、`send_message`、`followup_task`、`wait_agent`、`list_agents`、`interrupt_agent`、`close_agent`
- 发现：`tool_search`（**延迟加载工具**）、`request_plugin_install`
- Code Mode：执行 JavaScript（V8，`code-mode-runtime`），JS 内可嵌套调用其它工具

### 6.3 工具暴露（Exposure）

`ToolExposure` 有 `Direct / DirectModelOnly / Deferred / DeferredModelOnly / CodeModeOnly / Hidden`：当模型支持 `tool_search` 时，MCP 工具默认走 **Deferred**——不放进 prompt 的 tools 列表，模型需先 `tool_search` 才能使用（可通过 MCP server / app 的 `omit_tools_from` 配置调整，见 `spec_plan.rs::apply_mcp_tool_exposure_policy`）。这是控制工具数量与上下文体积的关键设计。

### 6.4 一次 shell 调用的生命周期

```mermaid
sequenceDiagram
  participant M as Model
  participant T as try_run_sampling_request
  participant R as ToolCallRuntime
  participant O as ToolOrchestrator
  participant P as execpolicy/Guardian/User
  participant S as Sandbox(Seatbelt/bwrap/Win)
  M->>T: function_call exec_command
  T->>R: handle_tool_call (立即派发)
  R->>O: run(req)
  O->>P: 1) 是否需要审批？
  P-->>O: allow / prompt→用户批准 / forbidden
  O->>S: 2) 在选定沙箱中首次执行
  S-->>O: 输出 或 sandbox denied
  alt 被沙箱拒绝且策略允许升级
    O->>P: 重新审批（Guardian 只覆盖已审查的权限）
    O->>S: 3) 放宽沙箱重试
  end
  O-->>R: 输出（截断/格式化）
  R-->>T: function_call_output 写入历史
  T->>M: 下一次采样
```

---

## 7. 上下文工程（Context Engineering）

| 层次 | 来源 |
| --- | --- |
| Base instructions（系统提示） | `protocol/src/prompts/base_instructions/default.md`；按模型另有 `core/gpt_5_*_prompt.md` 等；模型目录可下发 |
| 权限说明 | `prompts/templates/permissions/`（按 sandbox_mode × approval_policy 组合拼装） |
| AGENTS.md | `core/src/agents_md.rs`：从项目根（默认以 `.git` 为标记）到 cwd 逐级收集并拼接；支持 `AGENTS.override.md`、fallback 文件名 |
| World State | `core/src/context/world_state/*`：环境、cwd、可用工具、模型、协作模式、权限等，**变化时才以增量形式写入历史**（`record_step_world_state_if_changed`） |
| Skills / Plugins / Apps | `@mention` 或隐式触发后，把说明注入为上下文条目 |
| 历史 | `core/src/context_manager/history.rs`：模型窗口 + token 估算 + 规范化 |
| 压缩 | 本地：`compact.rs`（用 `prompts/templates/compact/prompt.md` 让模型写“交接摘要”）；远程：`compact_remote_v2*.rs`（服务端压缩，保留最近消息/图片预算） |

Prompt 缓存友好：`ModelClientSession` 每轮复用 WebSocket 连接 + `previous_response_id` 做增量请求，并有 `prompt_cache_key`。

---

## 8. 安全模型

- **沙箱模式** `SandboxMode`：`read-only`（默认）/ `workspace-write` / `danger-full-access`，以及更细的分离式文件系统策略。
  - macOS：`/usr/bin/sandbox-exec`（Seatbelt），`.git`、`.codex` 保持只读
  - Linux：bubblewrap（优先系统 `bwrap`，否则用捆绑版）+ Landlock 兼容路径；`codex-linux-sandbox` 通过 `arg0` 分发
  - Windows：`windows-sandbox-rs`（受限令牌/提升沙箱）
- **审批策略** `AskForApproval`：`untrusted` / `on-request`（默认）/ `never` / `granular`
- **execpolicy**：Starlark 风格 `prefix_rule(pattern=..., decision=allow|prompt|forbidden)`，可在 `requirements.toml` 里由管理员强制
- **Guardian**：用一个隔离的 LLM 审查者自动审批高风险操作（`core/src/guardian/`、`ext/guardian-v2/v3`），有拒绝次数熔断
- **network-proxy**：受控出网，按域名/Unix socket 授权
- **process-hardening**：进程加固（禁 core dump、ptrace 等）

---

## 9. 扩展体系

| 机制 | 位置 | 说明 |
| --- | --- | --- |
| MCP 客户端 | `codex-mcp`、`rmcp-client` | 连接外部 MCP server；支持 OAuth、elicitation、资源；可向 server 透传沙箱状态（`codex/sandbox-state`） |
| 消息板 MCP 适配 | `message-board`、`message-board-mcp` | 多 Agent 共享消息板，可通过 rmcp 以 MCP server 形式暴露 |
| Skills | `skills/`、`ext/skills` | `SKILL.md` 目录，显式 `$skill` 或隐式触发注入 |
| Plugins / Marketplace | `core-plugins`、`plugin*` | 打包 skills + MCP + apps |
| Hooks | `hooks/` | command / mcp_tool / prompt / agent 四种处理器 |
| Extension API | `ext/extension-api` | `ToolContributor`、`ContextContributor`、`TurnLifecycleContributor`、`ApprovalReviewContributor`、`TurnItemContributor` 等 trait |
| 内置扩展 | `ext/*` | memories、web-search、image-generation、goal、queue、git-attribution、guardian、history-notes… |

---

## 10. 多 Agent

- 工具：`spawn_agent / send_message / followup_task / wait_agent / list_agents / interrupt_agent / close_agent`（v1 与 `multi_agents_v2` 两套实现）
- 控制面：`core/src/agent/control/*`（spawn、mailbox、residency、completion…）、`agent-roles`、`agent-graph-store`
- 默认上限：`DEFAULT_AGENT_MAX_THREADS = 6`、`DEFAULT_AGENT_MAX_DEPTH = 1`（`core/src/config/mod.rs:274/284`）
- 子 Agent 也是一个完整 Thread，消息通过 `Op::InterAgentCommunication` 投递到对方的输入队列

---

## 11. 持久化与可观测性

- `thread-store`：存储边界 trait（`ThreadStore`），本地实现 = **rollout JSONL**（`~/.codex/sessions/...rollout-*.jsonl`）+ **SQLite state DB**（元数据/索引）
- `rollout-trace`：可回放的轨迹包（`codex debug trace-reduce`）
- `otel`：OpenTelemetry 指标/trace；`analytics`、`feedback`
- 调试：`codex debug prompt-input` 可直接导出**模型实际看到的输入列表**（理解上下文工程的利器）；`codex debug models` 导出模型目录

---

## 12. CLI 子命令速览（`cli/src/main.rs`）

`codex`（TUI）、`exec`、`review`、`resume` / `fork` / `archive` / `delete`、`login` / `logout`、`mcp`、`plugin`、`app-server`、`remote-control`、`app`、`sandbox`、`execpolicy`、`apply`、`cloud`、`exec-server`、`features`、`doctor`、`debug`、`update`、`completion`。

---

## 13. 构建与开发

```bash
cd /home/gem/opencode-workspace/codex/codex-rs
# 需要先安装 Rust（rust-toolchain.toml 固定 1.99.1）、just、cargo-nextest
cargo build
cargo run --bin codex -- "explain this codebase to me"

just fmt                       # 格式化
just fix -p codex-core         # clippy 修复
just test -p codex-tui         # 按 crate 跑测试（nextest），全量很慢
just codex ...                 # 直接运行
just bazel-codex ...           # Bazel 方式（CI / 发布）
RUST_LOG=codex_core=debug codex -c log_dir=./.codex-log
```

> ⚠️ 当前开发机环境核查：只有 Node `v22.22.3`，**未安装 `cargo` / `rustc` / `just` / `bazel`**，暂时无法本地编译运行；需要先装 Rust 工具链再构建。

代码约定（从源码观察）：

- 测试与实现分文件：`foo.rs` + `foo_tests.rs`；`core/tests/` 下是集成测试（大量用 mock Responses server）
- 库代码禁止直接 `println!`（`#![deny(clippy::print_stdout, clippy::print_stderr)]`）
- 子目录 `AGENTS.md`：`code-mode-host`、`rollout-trace`、`exec-server/src/sandbox_integrity`、`tui/src/bottom_pane`（如：测试不得用 sleep/timeout 同步）
- 大量功能由 feature flag 控制（`features` crate，`codex features` 查看）

---

## 14. 推荐阅读路径

| 阶段 | 目标 | 文件 |
| --- | --- | --- |
| Day 1 上午 | 建立术语 | `codex-rs/docs/protocol_v1.md`、`protocol/src/protocol.rs`（`Op`、`EventMsg`） |
| Day 1 下午 | 吃透主循环 | `tasks/regular.rs` → `session/turn.rs::run_turn` → `run_sampling_request` → `try_run_sampling_request` → `stream_events_utils.rs::handle_output_item_done` |
| Day 2 上午 | 工具系统 | `tools/router.rs`、`tools/parallel.rs`、`tools/orchestrator.rs`、`tools/handlers/apply_patch.rs`、`unified_exec/process_manager.rs` |
| Day 2 下午 | 上下文 | `agents_md.rs`、`context/world_state/mod.rs`、`context_manager/history.rs`、`compact.rs`、`prompts/` |
| Day 3 上午 | 模型通信 | `core/src/client.rs`、`codex-api/README.md` |
| Day 3 下午 | 产品层 | `app-server-client/README.md`、`app-server/src/message_processor.rs`、`app-server/src/extensions.rs`、`tui/src/chatwidget.rs` |
| 进阶 | 按兴趣 | 安全（`sandboxing`、`linux-sandbox`、`execpolicy`、`guardian`）/ 多 Agent（`agent/control`）/ MCP（`codex-mcp`）/ Code Mode |

---

## 15. 与“从零写一个 Coding Agent”的对照

同目录下的 `coding-agent-from-scratch` 项目可以对照学习：

| 最小 Agent 概念 | Codex 中的工业化实现 |
| --- | --- |
| `while True: resp = llm(messages)` | `run_turn` 外层 loop + `needs_follow_up` 判定 |
| 解析 tool_calls 并执行 | `ToolRouter::build_tool_call` + `ToolCallRuntime`（流式即派发、读写锁控并发） |
| `subprocess.run(cmd)` | `unified_exec`：PTY 持久进程 + 沙箱 + 审批 + 升级重试 + 输出截断 |
| 直接写文件 | `apply_patch` 自定义 diff 格式 + `TurnDiffTracker` 汇总改动 |
| messages 列表 | `ContextManager`：规范化、token 估算、图片/音频处理、World State 增量 |
| 超长就截断 | 本地/远程压缩、PreTurn/MidTurn/PostTurn、异步压缩 |
| system prompt | base instructions + 权限模板 + AGENTS.md + skills/plugins 注入 |
| 无 | Hooks、MCP、多 Agent、Guardian 自动审查、持久化/resume/fork、遥测 |

---

## 16. 上手注意事项

1. `core` 和 `tui` 各 50 万行，**不要通读**，沿主循环调用链按需深入。
2. 大量行为受 feature flag 和 `config.toml`（`~/.codex/config.toml`，`CODEX_HOME` 可改）控制，读代码时注意 `features.enabled(Feature::X)` 分支。
3. 修改 app-server 协议类型后，用 `just write-app-server-schema` 重新生成 `app-server-protocol/schema/`（JSON / TypeScript）及 Python SDK；改 config 类型用 `just write-config-schema`，改 hooks 用 `just write-hooks-schema`。
4. `app-server/README.md` 实际是按功能记录的协议变更说明，查 API 语义时有用。
5. 仓库根目录当前没有 `AGENTS.md`，只有若干子目录级 `AGENTS.md`。
