# coding-agent-from-scratch 运行日志与核心流程说明

| 项目 | 内容 |
| --- | --- |
| 源码目录 | `/home/gem/opencode-workspace/coding-agent-from-scratch` |
| 新增模块 | `src/logger.ts`（约 140 行，零依赖） |
| 埋点范围 | 11 个源文件，覆盖 CLI → 会话 → Agent Loop → 流式解析 → 派发 → 权限/钩子/审批 → 工具执行 → 结果预算 → 用量成本 → 压缩 → 子 Agent → 外部工具 |
| 默认日志 | `~/.local/state/coding-agent/agent.log` |
| 部署状态 | 已重新部署到 `~/.local/share/coding-agent`，旧版本保留在 `coding-agent.bak` |
| 配套流程图 | `2026-11-24-coding-agent-from-scratch核心流程与日志对照图.html` |

---

## 一、怎么用

日志默认开启，不用改任何配置。正常运行 `coding-agent`，启动横幅会多一行日志路径：

```
coding-agent-from-scratch —— 输入任务开始;留空回车退出。Ctrl+C 中断当前回合。
(运行日志:/home/gem/.local/state/coding-agent/agent.log,级别 info)
```

**建议的学习方式**：开两个终端，一边跑 Agent，一边实时看日志。

```bash
# 终端 1：实时看日志
tail -f ~/.local/state/coding-agent/agent.log

# 终端 2：跑 Agent。学习阶段建议开 debug，能看到提示词、工具入参和输出
cd /path/to/project
AGENT_LOG_LEVEL=debug coding-agent
```

日志只写文件、不打到终端，所以 REPL 的流式输出和 `y/N` 审批提示都不会被干扰。

### 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `AGENT_LOG_FILE` | `~/.local/state/coding-agent/agent.log` | 日志路径；设为空串 `AGENT_LOG_FILE=` 则关闭日志 |
| `AGENT_LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error` / `off` |
| `AGENT_LOG_TZ` | `Asia/Shanghai` | 时间戳时区。本机 `/etc/localtime` 是 UTC，不显式指定的话 Node 打出的时间会比北京时间慢 8 小时 |
| `AGENT_LOG_MAX_BYTES` | `10485760`（10MB） | 启动时日志超过此大小就轮转为 `agent.log.1`（只保留一份旧文件） |

### 两个级别分别记什么

- **info**：完整的执行骨架。每一步“走到了哪、做了什么决定、花了多久”都有一行，适合日常使用和看清整体流程。一次两回合的简单任务大约 27 行。
- **debug**：在 info 基础上追加内容预览，包括系统提示词、下发给模型的工具 JSON Schema、每回合最后一条消息、每个流式内容块的开始和结束、工具原始入参和输出、会话落盘明细。适合逐行对照源码学习，体量约为 info 的 2 倍。

---

## 二、日志格式

```
2026-11-24 17:20:04.590+08:00 INFO  [perm] 权限决策 run=sko1l1 turn=1 tool=toolu_bdrk_01hG… name=list_files mode=default layer=只读工具 behavior=allow
└──────── 时间(带时区偏移) ───┘ └级别┘ └scope┘ └ 事件 ┘ └──────────────── 关联字段 + 业务字段（key=value）──────────────────┘
```

**三个关联字段把日志串成链路：**

| 字段 | 含义 | 用法 |
| --- | --- | --- |
| `run` | 每次调用 `runAgent` 生成一个 6 位 id。CLI 里每输入一条任务就是一个新的 run | `grep run=sko1l1` 抽出一条任务的全部日志 |
| `turn` | Agent Loop 的第几回合（每回合 = 一次模型请求 + 本回合的工具执行） | 看任务花了几回合、每回合做了什么 |
| `tool` | 工具调用 id（`toolu_…`），与会话文件 `.agent-session.jsonl` 里的 `tool_use.id` 一致 | `grep tool=toolu_xxx` 看单次工具调用从派发到结束的完整过程 |
| `parent` | 仅出现在子 Agent 的日志里，值是父 run | `grep parent=8wegiv` 抽出某个父任务派出的所有子 Agent |

带空格或引号的值会用 JSON 字符串形式加引号，方便用 `grep`、`awk` 处理。

---

## 三、scope 与源码、专栏文章对照

这张表就是“读日志 → 找代码”的索引：

| scope | 记录什么 | 源码位置 | 对应文章 |
| --- | --- | --- | --- |
| `cli` | 进程启动/退出、收到用户任务、审批提示的回答、Ctrl+C、每轮结束 | `src/cli.ts` | 08、20 |
| `session` | 会话文件加载、坏行跳过、残缺尾块丢弃、每条消息落盘（debug） | `src/session.ts` | 20 |
| `loop` | runAgent 开始/结束、回合开始、是否请求工具、Stop 钩子拦截、中断、maxTurns | `src/agent.ts` | 03、08 |
| `llm` | 发起流式请求、首个流事件耗时（首字延迟）、响应完成（stop_reason、内容块概要）、失败、模型回退 | `src/agent.ts` | 01、05、15 |
| `stream` | 内容块开始/结束（debug）、**工具块参数完整的那一刻立即派发** | `src/agent.ts` | 05、06 |
| `dispatch` | 每个工具调用走并行通道还是串行通道、本回合工具全部完成 | `src/streamingTools.ts` | 06 |
| `exec` | 单次工具调用：开始、参数校验、执行完成（耗时、输出字数）、失败原因 | `src/streamingTools.ts` | 02、04 |
| `hook` | PreToolUse / Stop 钩子的每一次决策（continue/block/modify） | `src/streamingTools.ts`、`src/agent.ts` | 09 |
| `perm` | 权限决策：**由哪一层拍板**（bypass 模式 / deny 规则 / 只读工具 / plan 模式 / allow 规则 / acceptEdits 模式 / 兜底询问用户） | `src/permissions.ts` | 07 |
| `approve` | 等待用户裁决、裁决结果、裁决回调异常 | `src/streamingTools.ts` | 07 |
| `budget` | 工具输出超限、外置存盘的文件路径 | `src/toolResultBudget.ts` | 14 |
| `usage` | 每回合 token 四分类（input / cacheRead / cacheWrite / output）、上下文水位、本回合成本、累计成本 | `src/agent.ts` | 10、12、16 |
| `compact` | 水位未达阈值跳过（debug）、触发压缩（边界、摘要条数、保留条数）、压缩完成 | `src/compact.ts` | 13 |
| `sub` | 派出子 Agent、子 Agent 返回结论（耗时、回合数、结论字数） | `src/tools/spawnAgent.ts` | 18 |
| `external` | 外部工具调用开始与返回 | `src/tools/external.ts` | 19 |

---

## 四、读懂一次完整任务（实测日志逐段解读）

下面是部署后在本机实测的一次真实运行：任务是“列出当前目录文件，一句话回答”，共 27 行 info 日志。

### ① 进程启动与会话加载

```
17:19:45.5 INFO [cli] ======== 进程启动 ======== pid=… cwd=/tmp/agent-smoke model=ppio/anthropic/claude-sonnet-5-5 …
17:19:45.5 INFO [session] 会话文件不存在,开新会话 file=/tmp/agent-smoke/.agent-session.jsonl
17:19:45.5 INFO [cli] 收到用户任务 input=列出当前目录文件，一句话回答 history=0
```

CLI 先从当前目录的 JSONL 恢复历史（文章 20），再进入 REPL 读取输入。`history=0` 表示这是新会话。

### ② runAgent 启动，进入第 1 回合

```
INFO [loop] runAgent 开始 run=sko1l1 … mode=default tools=read_file,list_files,bash,edit_file,spawn_agent history=0
INFO [loop] 回合开始 run=sko1l1 turn=1 messages=1 contextPct=0.0000
INFO [llm]  发起流式请求 … maxTokens=8192 messages=1 tools=5
INFO [llm]  收到首个流事件 … firstEventMs=18285
```

“对话”其实是每回合都把全部历史重发一遍（文章 01），所以 `messages` 会逐回合增长。`firstEventMs` 是首字延迟，这次网关用了 18 秒。

### ③ 边流边执行：工具块一完整就立刻派发

```
INFO [stream]   工具块参数已完整,立即派发(边流边执行) … name=list_files atMs=19040 input="{\"path\":\".\"}"
INFO [dispatch] 派发工具调用 … name=list_files lane=并行(立即开跑) seq=1
INFO [exec]     开始执行工具调用 … name=list_files
INFO [perm]     权限决策 … mode=default layer=只读工具 behavior=allow
INFO [exec]     工具执行完成 … isError=false runMs=0 totalMs=1 outChars=20
INFO [llm]      模型响应完成 … ms=19052 stopReason=tool_use blocks=tool_use:list_files
```

**这一段最值得看。** 注意时间顺序：工具已经执行完了，`模型响应完成` 才出现。这就是文章 06 的“流式工具执行”：工具调用的 JSON 参数一流完整就派发执行，不等整条消息结束。

- `lane=并行`：`list_files` 声明了 `isConcurrencySafe: true`，所以立刻开跑。`bash` 没有声明，按 fail-closed 默认走 `串行(排队)`（文章 04）。
- `layer=只读工具`：权限是在“只读工具”这一层放行的。换成 `bash` 会看到 `layer=兜底询问用户 behavior=ask`，接着出现 `[approve]` 的等待与结果。

### ④ 用量、成本、回填结果

```
INFO [usage] 用量与成本 … input=90 cacheRead=0 cacheWrite=1127 output=47 contextTokens=1217 contextPct=0.0061 turnCostUsd=0.00520
INFO [loop]  模型请求了工具,等待全部工具完成
INFO [dispatch] 本回合工具全部完成 count=1 errors=0 waitMs=0
INFO [loop]  工具结果已回填历史,进入下一回合 results=1
```

第 1 回合 `cacheWrite=1127`：系统提示和工具定义被写进 Prompt 缓存（文章 12）。`contextTokens` 是三类输入 token 之和，也就是上一轮修复的缺陷 5 修正后的口径。

### ⑤ 第 2 回合：命中缓存，模型收工

```
INFO [loop]  回合开始 … turn=2 messages=3 contextPct=0.0061
INFO [llm]   模型响应完成 … stopReason=end_turn blocks=text(34)
INFO [usage] 用量与成本 … input=152 cacheRead=1127 cacheWrite=0 … turnCostUsd=0.00118
INFO [loop]  模型未请求工具,准备收工
INFO [loop]  runAgent 结束 run=sko1l1 reason=completed turns=2 ms=25778 costUsd=0.00639 messages=4
```

第 2 回合 `cacheRead=1127`：上一回合写入的缓存被命中，这一回合成本只有第 1 回合的约 1/4。模型没有再请求工具（`stopReason=end_turn`），循环退出（文章 03）。

### ⑥ 退出

```
INFO [cli] 本轮任务结束 reason=completed costUsd=0.00639
INFO [cli] 输入流已关闭(EOF),退出
INFO [cli] ======== 进程正常退出 ========
```

---

## 五、其他关键场景的日志长相（均为实测）

**权限：deny 规则拦截敏感读**

```
INFO [perm] 权限决策 … name=read_file mode=default subject=/etc/shadow layer=deny规则 behavior=deny
WARN [exec] 工具调用以失败结束(作为 is_error 结果喂回模型) … reason="操作被拒绝:该操作被 deny 规则拦截。"
```

被拒绝不是崩溃，而是一条 `is_error` 结果喂回给模型，让它换个思路（文章 02、04）。

**子 Agent：通过 `parent` 关联父子链路**

```
INFO [sub]  派出子 Agent(上下文隔离,只用基础工具) run=8wegiv turn=1 tool=toolu_016E… task="统计…"
INFO [loop] runAgent 开始 run=tm3x97 parent=8wegiv sub=true … tools=read_file,list_files,bash,edit_file
… 子 Agent 自己的回合、工具、钩子日志，均带 parent=8wegiv …
INFO [loop] runAgent 结束 run=tm3x97 parent=8wegiv reason=completed turns=4 ms=18585
INFO [sub]  子 Agent 返回结论 run=8wegiv … ms=18585 turns=4 conclusionChars=191
```

子 Agent 的工具集里没有 `spawn_agent`，所以只会递归一层（文章 18）。

**Stop 钩子把 Agent 拽回去继续干**

```
INFO [loop] 模型未请求工具,准备收工 … turn=2
INFO [hook] Stop 钩子决策 … hook=0 decision=block message=再确认一下
INFO [loop] Stop 钩子拦下收工,注入消息后进入下一回合 … turn=2
INFO [loop] 回合开始 … turn=3
```

**上下文压缩**（实测时用 `AGENT_CONTEXT_WINDOW=2000` 人为触发）

```
INFO [compact] 触发压缩:摘要边界之前的历史 … contextPct=0.8625 threshold=0.8 boundary=1 toSummarize=1 keepTail=6
INFO [compact] 压缩完成 … ms=6916 summaryChars=687 messagesAfter=7 inputTokens=212 outputTokens=591
```

**工具结果预算：大输出外置存盘**

```
INFO [budget] 工具结果超限,已外置存盘 … name=bash chars=28892 cap=20000 file=/tmp/…/agent-tool-result-0.txt
INFO [exec]   工具执行完成 … outChars=28892 toModelChars=20096
```

`outChars` 和 `toModelChars` 的差值，就是没有进入模型上下文的部分（文章 14）。

**用户中断**

```
INFO [exec] 工具执行完成 … name=bash isError=true runMs=201
WARN [loop] 检测到用户中断(工具阶段),本回合已合法收尾
INFO [loop] runAgent 结束 … reason=interrupted turns=1
```

**模型调用失败**

```
ERROR [llm] 模型调用失败,以 error 事件结束本次运行 … status=401 err="Error: 401 {\"error\":{\"message\":\"模型不存在\"…"
INFO  [loop] runAgent 结束 … reason=error turns=1
ERROR [cli] 本轮任务以错误结束 …
```

**会话文件损坏时的自动修复**

```
WARN [session] 跳过无法解析的坏行 file=… badLines=1
WARN [session] 丢弃尾部未配对 tool_result 的残缺消息 dropped=1
INFO [session] 会话历史已恢复 file=… messages=1
```

---

## 六、常用分析命令

```bash
LOG=~/.local/state/coding-agent/agent.log

# 最近一次任务的完整链路
RUN=$(grep -o 'runAgent 开始 run=[a-z0-9]*' "$LOG" | tail -1 | cut -d= -f2)
grep "run=$RUN" "$LOG"

# 只看主干流程，去掉执行细节
grep "run=$RUN" "$LOG" | grep -E '\[(loop|llm|usage)\]'

# 单次工具调用的全过程（tool id 可从会话文件或日志里取）
grep 'tool=toolu_xxx' "$LOG"

# 某个任务派出的全部子 Agent
grep "parent=$RUN" "$LOG"

# 所有失败、拒绝与异常
grep -E ' (WARN|ERROR) ' "$LOG"

# 每个任务的回合数、耗时、成本
grep 'runAgent 结束' "$LOG" | grep -oE 'run=\S+|reason=\S+|turns=\S+|ms=\S+|costUsd=\S+' | paste - - - - -

# 首字延迟统计（网关响应快慢）
grep -oE 'firstEventMs=[0-9]+' "$LOG" | cut -d= -f2 | sort -n | awk '{a[NR]=$1} END{print "次数",NR,"中位数",a[int((NR+1)/2)],"最大",a[NR]}'

# 权限各层的拍板次数
grep -oE 'layer=\S+ behavior=\S+' "$LOG" | sort | uniq -c | sort -rn
```

---

## 七、实现说明

### 设计取舍

1. **零依赖、同步追加**。用 `appendFileSync` 逐行写入。日志顺序与实际执行顺序严格一致，并发工具交错执行的先后关系也能如实反映；进程被 kill 也不会丢失已写的行。对于一个交互式 CLI，同步写的开销可以忽略。
2. **日志失败不影响 Agent**。写入失败（无权限、磁盘满）时日志静默关闭，Agent 照常运行。已验证用不可写路径 `/root/nope/x.log` 启动，Agent 正常完成任务。
3. **显式传递上下文**。没有用 `AsyncLocalStorage`，因为它在 async generator 跨 `yield` 时上下文不可靠。改为 `logger.child({ run, turn, tool })` 逐层派生，通过 `ToolContext.log` 往下传：runAgent → 每回合 → 执行器 → 单次工具调用 → 子 Agent。
4. **权限决策记录“哪一层拍板”**。把 `decidePermission` 拆成 `decide()`（纯决策，返回结论和层名）加一层日志包装，函数签名只新增一个可选参数，原有行为不变。
5. **安全**。日志目录权限为 `700`，文件为 `600`，只有本人可读。日志不记录 API Key 和请求头。info 级别只记录工具入参前 200 字的预览，不记录文件内容；debug 级会包含工具输出预览（前 500 字），排查敏感项目时要注意这一点。

### 改动清单

| 文件 | 改动 |
| --- | --- |
| `src/logger.ts` | **新增**：Logger、子 logger、级别、时区、轮转、`preview()` 截断 |
| `src/agent.ts` | 主循环全流程埋点：run/turn 生命周期、流式事件、派发时机、用量成本、Stop 钩子、中断、回退、错误；统一的收尾日志 |
| `src/streamingTools.ts` | 单次工具调用全链路：校验 → 钩子 → 权限 → 审批 → 执行 → 预算；并行/串行派发通道 |
| `src/permissions.ts` | 记录拍板的层；拆出纯函数 `decide()` |
| `src/compact.ts` | 跳过、触发、找不到边界、完成 |
| `src/toolResultBudget.ts` | 外置存盘 |
| `src/session.ts` | 加载、坏行、残缺尾块、落盘 |
| `src/cli.ts` | 启动/退出、输入、审批回答、Ctrl+C、结束与错误；横幅显示日志路径；`SessionLog` 变量改名为 `sessionLog`，避免与 logger 混淆 |
| `src/tools/spawnAgent.ts` | 派出与返回，并把父 logger 传给子 Agent |
| `src/tools/external.ts` | 外部调用开始与返回 |
| `src/tools/types.ts` | `ToolContext` 新增可选字段 `log` |

`npx tsc --noEmit` 零错误。所有新增参数和字段都是可选的，未改变任何原有行为。

### 验证记录

| 场景 | 结果 |
| --- | --- |
| CLI 端到端（只读工具 + bash 审批） | ✅ 完整链路，审批异常记 ERROR |
| debug 级：子 Agent + PreToolUse/Stop 钩子 + 压缩 + 会话修复 | ✅ 209 行，覆盖 12 个 scope，父子 run 正确关联 |
| 工具结果预算 / deny 拒绝 / 参数校验失败 | ✅ |
| 用户中断 / 模型 401 错误 | ✅ |
| 外部工具 | ✅ |
| `AGENT_LOG_LEVEL=off`、`AGENT_LOG_FILE=` | ✅ 不产生日志文件 |
| 不可写日志路径 | ✅ 静默关闭，Agent 正常完成 |
| 时区：默认 / UTC / 非法值 / 空值 | ✅ 默认 `+08:00`；非法值退回 UTC；空值按默认处理 |
| 部署后 `coding-agent` 写入默认路径 | ✅ 自动创建 `~/.local/state/coding-agent/agent.log`（600 权限） |

---

## 八、提交建议

当前工作区有两批未提交的改动：上一轮的 7 个缺陷修复，和本次的日志功能。两者改在同几个文件里，最简单的做法是合成一次提交（想拆开的话可以用 `git add -p` 按块挑选）：

```bash
cd /home/gem/opencode-workspace/coding-agent-from-scratch
git checkout -b feat/logging
git add src/ deploy-coding-agent.sh
git commit -m "feat: 添加核心流程文件日志 + 修复 7 个缺陷"
```

需要回滚到上一次部署（无日志版本）时：

```bash
APP_HOME="$HOME/.local/share/coding-agent"
mv "$APP_HOME" "$APP_HOME.broken" && mv "$APP_HOME.bak" "$APP_HOME"
```
