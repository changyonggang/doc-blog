# TypeScript 语法基础与包管理科普（结合 pi 代码）

> 面向：没有写过 TypeScript（TS），想读懂 `/home/gem/opencode-workspace/pi` 代码的同学
> 依据：pi 快照 `5a14e69c0`（版本 1.5.2）；文中示例大多直接摘自或简化自仓库源码，并注明出处
> 阅读建议：第 1–3 章先建立整体认识，第 4–9 章是语法，遇到看不懂的代码时回来查；第 10–13 章讲包管理和工程配置；第 14 章是读 pi 代码的速查表

---

## 1. 先建立三个基本认识

### 1.1 TypeScript = JavaScript + 类型

- **JavaScript（JS）**：浏览器和 Node.js 运行的语言，动态类型，和 Python 一样变量没有固定类型；
- **TypeScript**：在 JS 语法上加了“类型标注”。类型只在**编写和检查阶段**存在，运行前会被**擦除**，最终跑的还是 JS。

```ts
// TS 写法
function add(a: number, b: number): number {
	return a + b;
}
// 擦除类型后的 JS（真正运行的东西）
function add(a, b) {
	return a + b;
}
```

一句话：**类型是给编辑器和检查器看的，不影响运行结果。** 所以读 pi 代码时，可以先把冒号后面的类型“跳过”，看懂逻辑，再回头看类型。

### 1.2 运行环境：Node.js（以及 Bun）

pi 是命令行程序，运行在 **Node.js**（≥ 22.19）上。Node.js 相当于 Python 的解释器 + 标准库：提供文件、进程、网络等能力（`node:fs`、`node:path`、`node:child_process`）。pi 也能用 **Bun**（另一个 JS 运行时）编译成单文件二进制。

一个很新的特性：**Node.js 22+ 可以直接运行 `.ts` 文件**（自动擦掉类型，叫 strip-only 模式）。这就是 pi 规定“只用可擦除语法”的原因（见 9.3）。

### 1.3 和你熟悉的语言对照

| 概念 | Python | Java | TypeScript |
| --- | --- | --- | --- |
| 运行时 | CPython | JVM | Node.js / Bun / 浏览器 |
| 包管理器 | pip / poetry | Maven / Gradle | **npm**（pi 用它）/ pnpm / yarn / bun |
| 依赖清单 | `pyproject.toml` | `pom.xml` | **`package.json`** |
| 锁文件 | `poetry.lock` | — | **`package-lock.json`** |
| 依赖目录 | `site-packages` / venv | `~/.m2` | 项目下的 **`node_modules/`** |
| 包仓库 | PyPI | Maven Central | **npm registry**（npmjs.com） |
| 编译/检查 | mypy | javac | **`tsc`**（TypeScript 编译器） |
| 测试框架 | pytest | JUnit | **vitest**（pi 用它） |
| 格式化/静态检查 | black / ruff | checkstyle | **biome**（pi 用它） |

---

## 2. 最小可运行例子

```bash
# 新建一个文件 hello.ts
cat > /tmp/hello.ts <<'EOF'
const name: string = "pi";
console.log(`hello ${name}`);
EOF
node /tmp/hello.ts          # Node 22.19+ 直接运行 .ts（擦除类型）
```

在 pi 仓库里：

```bash
cd /home/gem/opencode-workspace/pi
npm install --ignore-scripts   # 安装依赖（相当于 pip install -r）
npm run build                  # 编译所有包
npm run check                  # 格式 + 类型检查（tsc --noEmit）等
./pi-test.sh                   # 从源码运行 pi
```

---

## 3. 从 JS 继承来的基础语法

TS 是 JS 的超集，下面这些都是 JS 本身的语法，pi 代码里随处可见。

### 3.1 变量

```ts
const x = 1;      // 常量引用，不能重新赋值（最常用）
let y = 2;        // 可重新赋值
// var 是老写法，pi 里不用
```

`const` 只是“变量不能指向别的东西”，对象内部仍可修改：

```ts
const arr = [1, 2];
arr.push(3);      // 可以
// arr = [];      // 报错
```

### 3.2 基本值与特殊值

```ts
const s = "text";         // 字符串（单双引号都行）
const n = 42;             // 数字（整数和小数都是 number）
const b = true;           // 布尔
const u = undefined;      // “没有值”（未赋值、可选字段缺失）
const z = null;           // “明确为空”
```

JS 有两个“空”：`undefined` 和 `null`。pi 中 `undefined` 更常见（可选字段缺失），`null` 常用于“显式关闭”，例如 header 值为 `null` 表示删除该 header。

### 3.3 模板字符串

反引号 `` ` `` 包裹，`${}` 插值（类似 Python f-string）：

```ts
// packages/ai/src/api/anthropic-messages.ts
"user-agent": `claude-cli/${claudeCodeVersion}`,
```

### 3.4 对象与数组

```ts
const model = { id: "gpt-5", provider: "openai", contextWindow: 400000 };
model.id;                 // 点号访问
model["provider"];        // 方括号访问
const list = [1, 2, 3];
list.map((x) => x * 2);   // [2, 4, 6]
list.filter((x) => x > 1);
list.some((x) => x > 2);  // 是否存在
list.find((x) => x === 2);
```

pi 大量使用 `map / filter / some / find / flatMap`，相当于 Python 的列表推导。

### 3.5 解构与展开（非常常见）

```ts
// 对象解构：取出字段
const { id, provider } = model;
// 重命名 + 默认值
const { maxTokens = 4096 } = options;
// 剩余字段
const { transformHeaders: _transformHeaders, ...providerOptions } = options ?? {};
//      ↑ 取出并改名为 _transformHeaders（下划线表示“故意不用”）  ↑ 其余字段放进 providerOptions
```

最后一行出自 `packages/ai/src/models.ts`，作用是“从 options 里去掉 transformHeaders，剩下的传下去”。

```ts
// 展开 ...：复制并覆盖字段（类似 Python 的 {**a, **b}）
const requestModel = auth.baseUrl ? { ...model, baseUrl: auth.baseUrl } : model;
// 数组展开
const merged = [...baselineModels, ...dynamicModels];
```

### 3.6 箭头函数

```ts
function double(x) { return x * 2; }   // 普通函数
const double2 = (x) => x * 2;           // 箭头函数，单表达式自动 return
const log = (msg) => { console.log(msg); };  // 多语句要加大括号
```

pi 中回调几乎都写成箭头函数：

```ts
// packages/ai/src/models.ts
const apiFor = (model: Model<Api>): ProviderStreams | undefined => single ?? byApi?.[model.api];
```

### 3.7 三个“安全访问”运算符

| 运算符 | 含义 | 例子 |
| --- | --- | --- |
| `?.` 可选链 | 左边是 `null/undefined` 就直接得到 `undefined`，不报错 | `options?.signal?.aborted` |
| `??` 空值合并 | 左边是 `null/undefined` 时取右边（注意：`0`、`""` 不算空） | `options?.transport ?? "auto"` |
| `??=` | 左边为空时才赋值 | `this._nestedToolCalls ??= new NestedToolCallRunner(...)` |

`a ?? b` 和 `a || b` 的区别：`||` 会把 `0`、`""`、`false` 也当成“假”。pi 几乎都用 `??`。

### 3.8 条件、循环

```ts
if (x > 0) { ... } else if (x === 0) { ... } else { ... }
// 用 === 和 !==（严格相等），不要用 ==

for (const item of list) { ... }          // 遍历数组元素（最常用）
for (const [key, value] of Object.entries(obj)) { ... }  // 遍历对象键值
for (let i = 0; i < n; i++) { ... }
while (true) { ... break; }

switch (reason) {
	case "end_turn":
		return { stopReason: "stop" };
	case "max_tokens":
		return { stopReason: "length" };
	default:
		throw new Error(`Unhandled stop reason: ${reason}`);
}
```

### 3.9 类

```ts
// packages/ai/src/utils/event-stream.ts（简化）
class FifoQueue<T> {
	private incoming: T[] = [];        // 私有字段
	private outgoing: T[] = [];
	get length(): number {             // getter：用 queue.length 访问，不加括号
		return this.incoming.length + this.outgoing.length;
	}
	enqueue(value: T): void {
		this.incoming.push(value);
	}
}
```

pi 的 `AgentSession`、`ModelRuntime`、`SessionManager` 都是类。约定：以下划线开头的方法（`_beforeToolCall`）是内部方法。

### 3.10 异常

```ts
try {
	await doSomething();
} catch (error) {
	// error 的类型是 unknown，要先判断
	const message = error instanceof Error ? error.message : String(error);
} finally {
	cleanup();
}
throw new Error("something wrong");
```

---

## 4. 模块：import / export

每个 `.ts` 文件就是一个模块。pi 只用 **ES 模块（ESM）** 写法。

```ts
// 导出
export function createModels() { ... }
export const DEFAULT_THINKING_LEVEL = "medium";
export interface Model { ... }
export default function (pi: ExtensionAPI) { ... }   // 默认导出（扩展的入口就是这样）

// 导入
import { createModels } from "@earendil-works/pi-ai";        // 从 npm 包导入
import { lazyStream } from "./api/lazy.ts";                   // 从相对路径导入（pi 要求带 .ts 后缀）
import type { Model, Api } from "./types.ts";                 // 只导入类型（运行时被擦掉）
import * as path from "node:path";                            // 全部导入为命名空间
import { readFileSync } from "node:fs";                       // Node 内置模块加 node: 前缀

// 重新导出（包的入口文件常这样写）
// packages/agent/src/index.ts
export * from "./agent.ts";
export * from "./agent-loop.ts";
export { setDefaultStreamFn } from "./stream-fn.ts";
```

要点：

- **`import type`**：只要类型、不要运行时值时必须这么写（pi 开启了 `verbatimModuleSyntax`，见 13.1）；
- **相对导入带 `.ts` 后缀**：pi 的规则，构建时自动改写成 `.js`；
- **动态导入** `await import("./x.ts")`：运行时才加载模块。pi 一般禁止使用，唯一例外是懒加载重量级 SDK：

  ```ts
  // packages/ai/src/api/anthropic-messages.lazy.ts
  export const anthropicMessagesApi = (): ProviderStreams => lazyApi(() => import("./anthropic-messages.ts"));
  ```

---

## 5. 异步编程（读 pi 必须掌握）

pi 的核心就是“流式接收模型输出”，几乎所有 I/O 都是异步的。

### 5.1 Promise 与 async/await

**Promise** 表示“未来的一个值”（类似 Python 的 `asyncio.Future`、Java 的 `CompletableFuture`）。

```ts
async function loadConfig(): Promise<string> {     // async 函数总是返回 Promise
	const text = await readFile("config.json", "utf8");   // await 等待结果
	return text;
}
```

并发执行：

```ts
const results = await Promise.all([taskA(), taskB()]);    // 全部成功才返回，任一失败即失败
const settled = await Promise.allSettled([taskA(), taskB()]);  // 等全部结束，逐个看成功/失败
```

pi 的工具并行执行就是 `Promise.all`（`packages/agent/src/agent-loop.ts` 的 `executeToolCallsParallel`）。

### 5.2 “发射后不管”的立即执行异步函数

```ts
// packages/ai/src/api/anthropic-messages.ts（结构简化）
export const stream = (model, context, options) => {
	const stream = new AssistantMessageEventStream();
	(async () => {                    // ← 定义一个 async 箭头函数并立即调用
		try {
			// ... 发请求，循环 push 事件
			stream.push({ type: "done", reason: output.stopReason, message: output });
		} catch (error) {
			stream.push({ type: "error", reason: "error", error: output });
		}
	})();
	return stream;                    // ← 同步返回，后台继续跑
};
```

这个模式在 pi 的每个协议适配器里都出现：**先同步返回一个流对象，后台异步往里推事件**。

### 5.3 异步迭代：`for await`

```ts
for await (const event of response) {      // 逐个等待流中的事件
	if (event.type === "text_delta") process.stdout.write(event.delta);
}
```

能被 `for await` 遍历的对象实现了 `AsyncIterable` 接口。pi 的 `EventStream` 就是这样一个类：

```ts
// packages/ai/src/utils/event-stream.ts
export class EventStream<T, R = T> implements AsyncIterable<T> { ... }
```

### 5.4 异步生成器：`async function*` 与 `yield`

```ts
// packages/ai/src/api/openai-codex-responses.ts（签名）
async function* parseSSE(response: Response, signal?: AbortSignal): AsyncGenerator<Record<string, unknown>> {
	// ... 每解析出一个 SSE 事件就
	// yield event;
}
```

和 Python 的 `async def ... yield` 一样：边读边产出，调用方用 `for await` 消费。

### 5.5 取消：AbortSignal

JS 的标准取消机制。pi 的几乎每个异步函数都接收 `signal?: AbortSignal`：

```ts
const controller = new AbortController();
setTimeout(() => controller.abort(), 2000);        // 2 秒后取消
await models.complete(model, context, { signal: controller.signal });

// 函数内部检查
if (signal?.aborted) throw new Error("Request was aborted");
signal?.throwIfAborted();
```

---

## 6. 类型系统基础

### 6.1 类型标注

```ts
let count: number = 0;
function greet(name: string, times?: number): string { ... }   // ? 表示可选参数
const handler = (event: AgentEvent): void => { ... };          // void：无返回值
```

TS 会**自动推断**大多数类型，所以很多地方不写也行：`const x = 1` 自动是 `number`。

### 6.2 常用基础类型

| 类型 | 含义 |
| --- | --- |
| `string` / `number` / `boolean` | 基本类型 |
| `string[]` 或 `Array<string>` | 数组 |
| `[string, number]` | 元组（固定长度、每位类型固定） |
| `Record<string, string>` | 键值对象（类似 `dict[str, str]`） |
| `Map<K, V>` / `Set<T>` | 真正的映射与集合（pi 很常用） |
| `unknown` | “不知道是什么”，使用前必须先判断（安全） |
| `any` | 关闭类型检查（不安全，pi 规定尽量不用） |
| `never` | 不可能出现的值（用于穷尽检查，见 7.4） |
| `void` | 函数无返回值 |

### 6.3 interface 与 type：描述对象形状

```ts
// packages/ai/src/types.ts
export interface ImageContent {
	type: "image";
	data: string;        // base64
	mimeType: string;
}

export interface Usage {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	cacheWrite1h?: number;     // ? = 可选字段
	totalTokens: number;
	cost: { input: number; output: number; cacheRead: number; cacheWrite: number; total: number };
}
```

`type` 也能定义对象，还能定义联合类型等更多东西：

```ts
export type ThinkingLevel = "off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
export type ToolExecutionMode = "sequential" | "parallel";
```

经验法则：描述对象结构多用 `interface`（可扩展、可继承）；联合、别名、计算类型用 `type`。

**重要：TS 是“结构化类型”**。只要对象的形状对得上，就算同一类型，不需要显式声明“实现了某接口”（和 Go 的 interface 类似，和 Java 不同）。

### 6.4 继承与组合

```ts
// interface 继承
export interface SimpleStreamOptions extends StreamOptions {
	reasoning?: ThinkingLevel;
	thinkingBudgets?: ThinkingBudgets;
}

// type 交叉（&）：把两个类型的字段合起来
export type ProviderStreamOptions = StreamOptions & Record<string, unknown>;
```

### 6.5 字面量类型

类型可以是一个**具体值**：

```ts
type Role = "user" | "assistant" | "toolResult";   // 只能是这三个字符串之一
let r: Role = "user";
// r = "admin";   // 编译报错
```

这是 pi 最常用的“枚举”写法（pi 禁用 `enum` 关键字，见 9.3）。

### 6.6 函数类型

```ts
// 描述一个函数的签名
export type StreamFn = (
	model: Model<Api>,
	context: TranscriptContext,
	options?: SimpleStreamOptions,
) => AssistantMessageEventStream;

// 对象里的方法签名
interface AgentTool {
	execute: (toolCallId: string, params: unknown, signal?: AbortSignal) => Promise<AgentToolResult>;
}
```

---

## 7. 进阶类型（pi 代码的高频写法）

### 7.1 联合类型 + 可辨识联合（最重要）

一个值可能是几种结构之一，用一个公共字段（通常叫 `type` 或 `role`）区分。pi 的消息、事件、内容块全是这样设计的：

```ts
// packages/ai/src/types.ts（简化）
type ContentBlock = TextContent | ThinkingContent | ToolCall;
interface TextContent     { type: "text";     text: string }
interface ThinkingContent { type: "thinking"; thinking: string; thinkingSignature?: string }
interface ToolCall        { type: "toolCall"; id: string; name: string; arguments: JsonObject }

function render(block: ContentBlock) {
	if (block.type === "text") {
		block.text;            // 这里 TS 知道 block 一定是 TextContent
	} else if (block.type === "toolCall") {
		block.name;            // 这里一定是 ToolCall
	}
}
```

判断 `type` 之后，TS 会自动把变量“收窄”到对应分支的类型——这叫 **类型收窄（narrowing）**。读 pi 代码看到大量 `if (event.type === "...")` 就是在做这件事。

### 7.2 类型收窄的几种方式

```ts
if (typeof x === "string") { ... }          // 基本类型判断
if (error instanceof Error) { ... }         // 类实例判断
if (Array.isArray(value)) { ... }
if ("usage" in msg) { ... }                 // 字段存在判断
if (value === undefined) return;            // 排除 undefined
```

自定义收窄函数（**类型守卫**），返回值写成 `x is 类型`：

```ts
// packages/ai/src/api/openai-completions.ts
function isToolCallBlock(block: { type: string }): block is ToolCall {
	return block.type === "toolCall";
}
const toolCalls = message.content.filter(isToolCallBlock);   // 结果类型自动是 ToolCall[]
```

### 7.3 泛型：类型的参数

和 Java 泛型、Python `TypeVar` 一样，让函数/类适用于多种类型：

```ts
class FifoQueue<T> {                  // T 是类型参数
	private incoming: T[] = [];
	enqueue(value: T): void { ... }
	dequeue(): T | undefined { ... }
}
const q = new FifoQueue<string>();    // T = string

// 带默认值的泛型参数：R 默认等于 T
export class EventStream<T, R = T> implements AsyncIterable<T> { ... }

// 带约束的泛型：TApi 必须是 Api 的子类型
export interface Model<TApi extends Api> extends BaseModel<TApi> { ... }
const m: Model<"anthropic-messages"> = ...;
```

### 7.4 穷尽检查：never

```ts
// packages/ai/src/api/openai-responses-shared.ts
switch (status) {
	case "completed": return { stopReason: "stop" };
	case "incomplete": ...
	case "failed":
	case "cancelled": return { stopReason: "error" };
	case "in_progress":
	case "queued": return { stopReason: "stop" };
	default: {
		const _exhaustive: never = status;   // 如果以后新增了状态却没处理，这里会编译报错
		throw new Error(`Unhandled stop reason: ${_exhaustive}`);
	}
}
```

### 7.5 常用工具类型

| 写法 | 含义 | pi 中的例子 |
| --- | --- | --- |
| `Partial<T>` | T 的所有字段变可选 | `Partial<Record<ModelThinkingLevel, SamplingParams>>` |
| `Required<T>` | 所有字段变必填 | `Required<OpenAIResponsesCompat>` |
| `Pick<T, "a" \| "b">` | 只取部分字段 | `Pick<AgentLoopConfig, "beforeToolCall" \| "afterToolCall">` |
| `Omit<T, "a">` | 去掉某字段 | `Omit<AgentLoopTurnUpdate, "messages">` |
| `Record<K, V>` | 键为 K、值为 V 的对象 | `Record<string, string>` |
| `Extract<U, X>` | 从联合 U 中取出能匹配 X 的成员 | `Extract<StopReason, "stop" \| "length" \| "toolUse">` |
| `Exclude<U, X>` | 从联合中去掉 | `Exclude<ThinkingLevel, "xhigh" \| "max">` |
| `ReturnType<F>` | 函数返回值类型 | `ReturnType<typeof spawn>` |
| `Awaited<P>` | Promise 解开后的类型 | — |
| `keyof T` | T 所有键组成的联合 | `CustomAgentMessages[keyof CustomAgentMessages]` |
| `typeof x` | 取变量的类型 | `typeof globalThis.fetch` |

### 7.6 条件类型（读懂即可，不必会写）

```ts
// packages/ai/src/types.ts
export type ApiStreamOptions<TApi extends Api> = TApi extends keyof ApiOptionsMap
	? ApiOptionsMap[TApi]                         // 已知 API：用它专属的选项类型
	: StreamOptions & Record<string, unknown>;    // 自定义 API：用通用选项
```

读法：`A extends B ? X : Y` 就是“类型层面的三元表达式”。pi 用它实现“选了 Anthropic 模型就只能传 Anthropic 的选项”。

### 7.7 声明合并：允许别人往类型里加东西

```ts
// packages/agent/src/types.ts
export interface CustomAgentMessages {
	// 默认为空，应用通过“声明合并”扩展
}
export type AgentMessage = Message | CustomAgentMessages[keyof CustomAgentMessages];
```

同名 `interface` 会自动合并。coding-agent 在别处再写一个 `interface CustomAgentMessages { compactionSummary: ... }`，`AgentMessage` 就自动多了一种消息类型。这是 pi “内核不认识应用消息，但类型依然安全”的关键手法。

### 7.8 几个特殊语法

| 语法 | 含义 | 例子 |
| --- | --- | --- |
| `x as T` | 类型断言：“相信我，它就是 T”（不做运行时转换，慎用） | `(input.api as ProviderStreams)` |
| `x!` | 非空断言：“它一定不是 null/undefined” | `budgets[level]!` |
| `as const` | 把字面量冻结成最窄类型（只读、字面量） | `snippet: "..." , guidelines: [...] } as const` |
| `satisfies T` | 检查值符合 T，但保留值自身更精确的类型 | `{ ...base, thinkingEnabled: false } satisfies AnthropicOptions` |
| `readonly` | 只读字段 / 只读数组 | `readonly id: string`、`readonly string[]` |
| `keyof typeof obj` | 取某个对象常量的键联合 | — |

`as` 和 `!` 会绕过检查，pi 的规范要求“只在 TS 无法表达但确实成立的地方使用，并写注释说明原因”。

---

## 8. 运行时校验：类型挡不住外部数据

**类型在运行时已经不存在了**。从网络、文件、模型输出拿到的数据，TS 无法保证它真的符合类型。所以 pi 在“信任边界”用 **JSON Schema** 做运行时校验：

```ts
// 工具参数用 TypeBox 写 schema，同时得到 TS 类型
import { Type, type Static } from "typebox";

const schema = Type.Object({
	path: Type.String({ description: "Path to the file to read" }),
	offset: Type.Optional(Type.Number()),
});
type ReadInput = Static<typeof schema>;   // 自动推导出 { path: string; offset?: number }
```

- 同一份 schema：发给模型作为工具参数说明 + 运行时校验模型给的参数 + 推导 TS 类型；
- pi 有自己的无 `eval` 校验器 `@earendil-works/pi-schema`；
- 规范：**只在信任边界做运行时检查**，类型已经保证的地方不要重复 `typeof` 判断。

---

## 9. pi 的代码风格约定（读代码时会遇到）

### 9.1 文件与命名

| 约定 | 例子 |
| --- | --- |
| 文件名小写连字符 | `agent-session.ts`、`model-runtime.ts` |
| 类型/类用大驼峰 | `AgentSession`、`ToolDefinition` |
| 函数/变量小驼峰 | `createProvider`、`streamSimple` |
| 常量全大写下划线 | `DEFAULT_MAX_LINES`、`CACHE_WARMING_MINIMUM_EXPECTED_SAVINGS` |
| 内部方法下划线开头 | `_beforeToolCall`、`_installAgentToolHooks` |
| 测试文件 `*.test.ts` | `packages/ai/test/abort.test.ts` |
| 懒加载包装 `*.lazy.ts` | `anthropic-messages.lazy.ts` |
| 缩进用 Tab | biome 统一格式 |

### 9.2 注释

```ts
/** 文档注释（JSDoc）：写在导出项上，编辑器悬停可见 */
export function retryDelayMs(...) { ... }

// 普通注释：解释“为什么”，而不是“做什么”
// OpenRouter counts the input with its own tokenizer ... (#10497)
```

注释里的 `#10497` 指 GitHub issue 编号，可去 `github.com/earendil-works/pi/issues/10497` 查背景。

### 9.3 只用“可擦除”语法

因为 Node 直接运行 `.ts` 时只是**删掉类型**，所以不能用那些需要生成额外 JS 代码的 TS 特性：

| 禁用 | 替代写法 |
| --- | --- |
| `enum Color { Red, Green }` | `type Color = "red" \| "green"` 或 `as const` 对象 |
| `namespace Foo { }` | 普通模块 |
| `constructor(private x: number)`（参数属性） | 显式声明字段，在构造函数里赋值 |
| `import x = require("...")` | `import x from "..."` |

### 9.4 其他规则（来自 `AGENTS.md`）

- 不用 `any`；不写内联动态导入；
- 快捷键不能硬编码；
- 资源路径通过 `src/config.ts` 的 helper 解析；
- 改完代码跑 `npm run check`。

---

## 10. 包管理：npm 基础

### 10.1 `package.json`：项目说明书

```json
{
	"name": "@earendil-works/pi-ai",          // 包名；@xxx/ 是“作用域”（组织名）
	"version": "1.5.2",                         // 语义化版本：主.次.补丁
	"type": "module",                           // 用 ES 模块
	"main": "./dist/index.js",                  // 老式入口
	"types": "./dist/index.d.ts",               // 类型声明入口
	"exports": { ... },                         // 新式入口表（见 10.4）
	"files": ["dist", "README.md"],             // 发布到 npm 时包含哪些文件
	"engines": { "node": ">=22.19.0" },         // 要求的 Node 版本
	"scripts": { "build": "...", "test": "vitest --run" },   // 命令别名
	"dependencies": { ... },                    // 运行时依赖
	"devDependencies": { ... },                 // 只在开发/构建时需要
	"peerDependencies": { ... }                 // 由宿主提供的依赖（见 12.3）
}
```

### 10.2 三种依赖

| 字段 | 什么时候装 | pi 例子 |
| --- | --- | --- |
| `dependencies` | 使用这个包的人也会装 | coding-agent 依赖 `chalk`（终端着色）、`undici`（HTTP）、`yaml` |
| `devDependencies` | 只有开发这个包时装 | `vitest`（测试）、`@types/node`（Node 的类型声明） |
| `peerDependencies` | 不自己装，要求“宿主”提供 | pi 扩展包声明 `@earendil-works/pi-coding-agent: "*"` |

`@types/xxx` 是给 JS 写的库补充的类型声明包（例如 `@types/node`、`@types/semver`）。

### 10.3 版本号写法

| 写法 | 含义 |
| --- | --- |
| `"1.5.2"` | 精确版本（**pi 要求直接依赖全部这样写**） |
| `"^1.5.2"` | 兼容 1.x.x 中 ≥ 1.5.2 的版本 |
| `"~1.5.2"` | 只接受 1.5.x 中 ≥ 1.5.2 的版本 |
| `"*"` | 任意版本 |

### 10.4 `exports`：控制别人能 import 什么

```json
// packages/ai/package.json（节选）
"exports": {
	".":            { "types": "./dist/index.d.ts",  "import": "./dist/index.js" },
	"./models":     { "types": "./dist/models.d.ts", "import": "./dist/models.js" },
	"./providers/*":{ "types": "./dist/providers/*.d.ts", "import": "./dist/providers/*.js" }
}
```

对应的导入路径：

```ts
import { createModels } from "@earendil-works/pi-ai";                          // "."
import { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";  // "./providers/*"
```

没列在 `exports` 里的文件，外部无法导入——这是包的“公开 API 边界”。

### 10.5 `node_modules` 与依赖解析

- `npm install` 把所有依赖装进项目根的 `node_modules/`；
- `import "chalk"` 时，Node 从当前文件所在目录逐级向上找 `node_modules/chalk`；
- 不要提交 `node_modules`，它由锁文件重建。

### 10.6 锁文件 `package-lock.json`

记录**每一个**依赖（包括依赖的依赖）的确切版本和下载校验和。作用：任何人、任何时间安装都得到完全一致的依赖树。

| 命令 | 作用 |
| --- | --- |
| `npm install` | 按 `package.json` 安装，必要时更新锁文件 |
| `npm ci` | **严格按锁文件**干净安装（CI 用） |
| `npm install --package-lock-only` | 只更新锁文件，不装包 |
| `--ignore-scripts` | 不执行依赖的安装脚本（`postinstall` 等，见 12.1） |

### 10.7 常用 npm 命令

```bash
npm install                     # 安装全部依赖
npm install chalk@6.0.0         # 添加依赖（pi 的 .npmrc 会自动写成精确版本）
npm install -D vitest           # 添加开发依赖
npm uninstall chalk
npm run build                   # 运行 package.json 里 scripts.build
npm run check
npm test                        # 等于 npm run test
npx vitest --run foo.test.ts    # 运行 node_modules/.bin 里的命令
npm ls chalk                    # 查看依赖树中 chalk 的版本
npm audit                       # 依赖安全审计
npm publish                     # 发布到 npm（pi 由 CI 发布，不要手动）
```

---

## 11. Monorepo：pi 的仓库组织

### 11.1 npm workspaces

pi 一个仓库里有 12 个包 + 3 个应用，靠根 `package.json` 的 `workspaces` 字段组织：

```json
// /home/gem/opencode-workspace/pi/package.json
{
	"name": "pi-monorepo",
	"private": true,                   // 根本身不发布
	"workspaces": ["packages/*", "apps/*", ...]
}
```

效果：

- 根目录执行一次 `npm install`，所有子包的依赖统一装到根 `node_modules/`；
- 子包互相引用时，`node_modules/@earendil-works/pi-ai` 是一个**软链接**，指向 `packages/ai`，改源码立刻生效；
- `npm run test --workspace packages/ai`：只在某个子包里运行脚本；`--workspaces` 对所有子包运行。

### 11.2 包之间的依赖

```json
// packages/coding-agent/package.json（节选）
"dependencies": {
	"@earendil-works/pi-agent-core": "1.5.2",
	"@earendil-works/pi-ai": "1.5.2",
	"@earendil-works/pi-tui": "1.5.2",
	"chalk": "6.0.0",
	"undici": "8.12.4",
	"typebox": "1.3.27"
}
```

依赖方向决定构建顺序（根 `build` 脚本）：

```text
telemetry → schema → chord → tui → codemode → mcp → ai → durable → env → agent → coding-agent
```

### 11.3 锁步版本

所有包永远同一个版本号（现在都是 1.5.2），发布时一起升级（`npm run version:patch` 会同步所有包版本）。好处是不需要维护“哪个版本的 ai 配哪个版本的 agent”。

### 11.4 开发时怎么找到源码而不是编译产物

包对外的入口是 `dist/`（编译产物），但开发时希望编辑器直接跳到 `src/`。根 `tsconfig.json` 用 `paths` 把包名映射回源码：

```json
"paths": {
	"@earendil-works/pi-ai": ["./packages/ai/src/index.ts"],
	"@earendil-works/pi-agent-core": ["./packages/agent/src/index.ts"]
}
```

测试也一样：`vitest.base.ts` 把包名指向 `src`，所以多数测试不需要先 build。

---

## 12. pi 的供应链安全规则（为什么包管理这么“严”）

### 12.1 安装脚本的风险

npm 包可以在 `package.json` 里写 `preinstall` / `postinstall` 脚本，**安装时会自动执行任意代码**——这是供应链攻击的主要入口。pi 的对策：

- 本地与 CI 安装一律 `npm install|ci --ignore-scripts`；
- coding-agent 的 install-lock 生成器会检测带安装脚本的依赖，只允许白名单里的两个（`@google/genai`、`protobufjs`），新增即报错。

### 12.2 `.npmrc` 配置

```ini
# /home/gem/opencode-workspace/pi/.npmrc
save-exact=true                                  # npm install 时自动写精确版本
min-release-age=2                                # 不安装发布不满 2 天的版本（防“刚发布就被投毒”）
min-release-age-exclude[]=@earendil-works/*      # 自家包除外
```

### 12.3 扩展包的 peerDependencies

写 pi 扩展并发布成包时：

```json
{
	"peerDependencies": {
		"@earendil-works/pi-coding-agent": "*",
		"@earendil-works/pi-ai": "*",
		"typebox": "*"
	}
}
```

这些包由 pi 宿主提供，扩展里 `import` 它们时会被映射到 pi 自己的那一份。如果放进 `dependencies`，会装出第二份副本，导致“两套类、两个注册表”的问题。

### 12.4 其他规则

| 规则 | 机制 |
| --- | --- |
| 直接依赖必须精确版本 | `npm run check:pinned-deps` |
| 锁文件改动要显式许可 | pre-commit 钩子拦截，需 `PI_ALLOW_LOCKFILE_CHANGE=1` |
| 每日审计 | CI `npm audit --omit=dev` 与 `npm audit signatures` |
| 升级 `undici` 必读更新说明 | `AGENTS.md` 要求 |

---

## 13. 工程配置文件

### 13.1 `tsconfig.json`：TS 编译器配置

```json
// tsconfig.base.json（节选）
{
	"compilerOptions": {
		"target": "ES2024",                       // 输出的 JS 语法版本
		"module": "Node16",                       // 模块系统（ESM，按 Node 规则解析）
		"strict": true,                           // 开启全部严格检查（必开）
		"erasableSyntaxOnly": true,               // 只允许可擦除语法（见 9.3）
		"verbatimModuleSyntax": true,             // 仅类型的导入必须写 import type
		"allowImportingTsExtensions": true,       // 允许 import "./x.ts"
		"rewriteRelativeImportExtensions": true,  // 编译时把 .ts 改写成 .js
		"declaration": true,                      // 生成 .d.ts 类型声明文件
		"sourceMap": true                         // 生成源码映射，方便调试
	}
}
```

- 根 `tsconfig.json`：`noEmit: true`，只做类型检查（`npm run check` 里的 `tsc --noEmit`）；
- 各包 `tsconfig.build.json`：真正编译到 `dist/`。

### 13.2 编译产物

`tsc` 编译一个包后在 `dist/` 里得到：

| 文件 | 作用 |
| --- | --- |
| `*.js` | 可运行的 JS |
| `*.d.ts` | 类型声明（给使用者的编辑器和 tsc 用） |
| `*.js.map` / `*.d.ts.map` | 源码映射（调试和“跳转到源码”） |

### 13.3 其他工具

| 工具 | 作用 | 位置/命令 |
| --- | --- | --- |
| **biome** | 格式化 + lint（相当于 prettier + eslint） | `biome.json`；`npm run check` 自动修复格式 |
| **vitest** | 测试框架（类 Jest/pytest） | `*.test.ts`；`./test.sh` 或单个文件运行 |
| **esbuild** | 极快的打包器 | coding-agent 打成单个 `dist/bundle/cli.js` |
| **jiti** | 运行时即时加载 TS | 加载用户扩展（扩展无需预编译） |
| **husky** | Git 钩子 | `.husky/pre-commit` 运行 `npm run check` |

---

## 14. 读 pi 代码的速查表

### 14.1 常见写法对照

| 你看到 | 意思 |
| --- | --- |
| `options?.signal?.aborted` | 层层安全取值，任一层为空就得到 undefined |
| `a ?? b` | a 为空（null/undefined）才用 b |
| `{ ...x, y: 1 }` | 复制 x 并覆盖 y |
| `const { a, ...rest } = obj` | 取出 a，其余放进 rest |
| `(async () => { ... })()` | 后台立即执行一段异步代码 |
| `for await (const e of stream)` | 逐个等待流中的事件 |
| `async function*` + `yield` | 异步生成器 |
| `if (x.type === "text")` | 可辨识联合的类型收窄 |
| `function f(x): x is T` | 类型守卫 |
| `Model<"anthropic-messages">` | 泛型参数取具体字面量 |
| `import type { X }` | 只导入类型 |
| `export * from "./a.ts"` | 把 a 的导出全部转出 |
| `satisfies T` | 校验形状但保留精确类型 |
| `as const` | 字面量变只读最窄类型 |
| `x!` | 断言非空 |
| `/** ... */` | 文档注释 |
| `#12345` 出现在注释里 | GitHub issue 编号 |

### 14.2 推荐的阅读起点

| 顺序 | 文件 | 为什么 |
| --- | --- | --- |
| 1 | `packages/agent/src/types.ts` | 全是 interface 与联合类型，练习读类型 |
| 2 | `packages/agent/src/agent-loop.ts`（952 行） | async/await、Promise.all、for await、可辨识联合的综合运用 |
| 3 | `packages/ai/src/utils/event-stream.ts` | 泛型类 + AsyncIterable 的完整实现 |
| 4 | `packages/ai/src/api/simple-options.ts` | 小而纯的函数，看业务逻辑 |
| 5 | `packages/coding-agent/examples/extensions/hello.ts`、`permission-gate.ts` | 最短的扩展，理解默认导出与事件订阅 |
| 6 | `packages/ai/package.json`、根 `package.json` | 包管理字段对照第 10–11 章 |

### 14.3 编辑器建议

用 VS Code 打开 `/home/gem/opencode-workspace/pi`（它内置 TS 支持）：

- 鼠标悬停看推断出的类型和文档注释；
- `F12` 跳转到定义，`Shift+F12` 查找所有引用；
- 先在根目录运行一次 `npm install --ignore-scripts`，否则会满屏“找不到模块”。

### 14.4 动手练习

```bash
cd /home/gem/opencode-workspace/pi
npm install --ignore-scripts
npm run check                                   # 看看类型检查和格式检查是什么样
cd packages/ai
node "$(git rev-parse --show-toplevel)/node_modules/vitest/dist/cli.js" --run test/abort.test.ts   # 跑一个测试
```

然后试着改一处类型（例如把某个字段类型从 `string` 改成 `number`），再跑 `npm run check`，体会 TS 如何在运行前发现错误。

---

## 15. 延伸学习资料

| 资料 | 说明 |
| --- | --- |
| TypeScript 官方手册 Handbook（typescriptlang.org/docs） | 系统学习类型系统，重点读 Everyday Types、Narrowing、Generics |
| MDN JavaScript 指南（developer.mozilla.org） | JS 基础、Promise、async/await、模块 |
| Node.js 文档（nodejs.org/docs） | `fs`、`path`、`child_process`、“Running TypeScript Natively” |
| npm 文档（docs.npmjs.com） | package.json、workspaces、lockfile、exports |
| pi 仓库 `AGENTS.md` | pi 自己的代码规范与命令 |
