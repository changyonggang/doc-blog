# desktop-base-img MR!1 评审：fix: Browser Use 默认零页面启动，后台呈现首个窗口

| 项目 | 内容 |
| --- | --- |
| 仓库 | `<内部GitLab组>/desktop-base-img`（内部 GitLab） |
| MR | !1　`feat/fix-browser-startup-tab` → `main` |
| 作者 / 状态 | majian11 / **已合并**（2026-11-17 创建；合并提交 `8e1335c`；无 reviewer、无 approval、0 条评论） |
| 评审范围 | `b5e00dc...70404ba`，共 8 个提交、8 个文件，+812 / −233 |
| 评审日期 | 2026-11-19 |
| 关联改动 | OMP 侧 oh-my-pi !257（内部 GitLab）（`feat/browser-use-tab` → `beta/mico-sandbox`，**仍为 opened**） |

## 1. 结论

**有条件通过，需要后续修复。** 网关从纯 TCP 转发改成了 HTTP 代理加 WebSocket 升级转发，首窗呈现放到后台执行，还做了 Chromium 进程归属校验和取消处理，整体设计合理，测试也比较扎实。但有三个问题需要尽快跟进：

1. **"默认零页面"目前在线上不会生效。** 网关只有收到 `X-OMP-CDP-New-Tab: 1` 才走零页面路径。发送这个头的 OMP 改动（oh-my-pi !257）还没合并，而且触发它的开关是 `browser.desktopSkipStartupPage`，不是 MR 描述里的 `browser.cdpNewTab`。我实测过：不带标记的客户端再主动建一个任务页，仍然会出现两个页面（`chrome://newtab/` 加任务页），也就是原问题照旧存在。
2. **MR 描述、README 和 Dockerfile 注释都与最终代码不一致。** 描述说"移除旧客户端的占位页分支"，但最终代码按请求头保留了这个分支。最后一个提交 `70404ba` 把 README 和 Dockerfile 注释恢复成了旧的"补一个屏幕外后台页面"，这已经是错误描述。
3. **首窗呈现有 10 秒的硬超时，超时后什么日志都不打。** 客户端如果在冷启动 10 秒之后才建页，窗口会保持 `normal`，不会最大化，网关日志里也看不出来。已用真实 Chromium 复现。

## 2. 改动概览

| 文件 | 变化 | 说明 |
| --- | --- | --- |
| `cdp-gateway.mjs` | +123/−60 | 纯 TCP 转发改为 `http.createServer` 加 `upgrade` 转发；新增 `X-OMP-CDP-New-Tab` 分流和 `ensureClientPage`；冷启动用 `omp-chrome --cdp-only`；首窗呈现在后台执行 |
| `ensure-hidden-page.mjs` | +131/−102 | 删除 `ensureHiddenPage`，新增 `presentFirstChromeWindow`（进程归属校验、`Target.setDiscoverTargets` 回放、按 windowId 选首窗、`AbortSignal` 贯穿全程） |
| `omp-chrome` | +18/−26 | 新增 `--cdp-only`：进程已在时直接退出；冷启动加 `--no-startup-window`，不写 visible flag；profile 路径和 flag 路径改为可由环境变量覆盖；删掉了无效的 ext_args |
| `start-desktop.sh` | 注释 | — |
| 测试 | +539/−44 | 新增 `browser-startup.integration.test.mjs`、`window-presentation.test.mjs`；`omp-chrome.test.mjs` 有补充 |

提交历史：`bd43974 → 1e048a0 → bac25ad → 45d3a5a`（功能），之后 `3d8a538 / d98d2d8 / 782c0ca`（CI 测试镜像先加后删，净效果为零），最后 `70404ba`（恢复 Dockerfile 和 README）。

最终请求流程：

```mermaid
sequenceDiagram
    participant C as CDP 客户端(OMP)
    participant G as cdp-gateway :9222
    participant L as omp-chrome --cdp-only
    participant B as Chromium :9223
    C->>G: GET /json/version [X-OMP-CDP-New-Tab: 1?]
    G->>L: spawn（未运行时）
    L->>B: exec chromium --no-startup-window
    G->>B: TCP 就绪轮询
    G-->>B: 后台 presentFirstChromeWindow（10s 生命周期）
    alt 无标记（旧客户端）
        G->>B: /json/list 为空则 PUT /json/new?chrome://newtab/
    end
    G->>B: 透传 HTTP
    C->>G: WS upgrade
    G->>B: 重建请求头后透传
    C->>B: Target.createTarget（任务页）
    B-->>G: Target.targetCreated → 首窗最大化
```

## 3. 验证情况（本次评审在 Linux 开发机上实测，提交 `70404ba`）

| 项目 | 结果 |
| --- | --- |
| `node --test`（cdp-gateway / ensure-hidden-page / window-presentation / omp-chrome，共 24 项） | ✅ 全部通过 |
| `browser-startup.integration.test.mjs`（5 项，**含真实 Linux Chromium 零页面冷启动和回收**） | ✅ 全部通过（MR 中这一项因本机环境跳过，本次已补测） |
| `bash -n omp-chrome start-desktop.sh`、`git diff --check` | ✅ |
| `bun test desktop-auth.test.mjs` | ❌ 3/4 失败，但基线 `b5e00dc` 上同样失败，这个 MR 没有改动相关文件，属于本机环境问题，与 MR 无关 |
| 补充实验 A：标记客户端连上后 11 秒才建页 | ❌ 首窗 `windowState=normal`，网关无任何日志（见问题 3） |
| 补充实验 B：不带标记的客户端发现后主动建任务页 | ❌ 最终页面为 `['chrome://newtab/', 'about:blank']`，多出一个空白页（见问题 1） |
| Linux sidecar / Dock / noVNC 端到端 | ⚠️ MR 描述中写明"待验证"，本次也未覆盖 |

## 4. 问题清单

| # | 级别 | 问题 | 位置 |
| --- | --- | --- | --- |
| 1 | **P0** | 零页面依赖 OMP 发送的请求头，而 OMP 侧尚未合并；MR 写的配置项不对 | `cdp-gateway.mjs:34,326`，MR 描述 |
| 2 | **P1** | README 和 Dockerfile 注释被 `70404ba` 回退成错误描述；MR 描述与代码不符 | `README.md:44-45`，`Dockerfile:120` |
| 3 | **P1** | 首窗呈现固定 10 秒超时，超时和跳过都没有日志 | `ensure-hidden-page.mjs:7,133-147` |
| 4 | P2 | 不带标记的 `/json/version` 也会补页，健康探测类请求会让 Chromium 常驻 | `cdp-gateway.mjs:35,326`，`idleTick` |
| 5 | P2 | 补页前的 `hasPageTarget` 只有 1 秒超时，冷启动时容易失败，失败后不重试 | `cdp-gateway.mjs:57,69` |
| 6 | P2 | 启动器提前非 0 退出时，网关仍会白等满 20 秒 | `cdp-gateway.mjs:121-148` |
| 7 | P3 | WS 升级失败时直接断开连接，不返回 HTTP 错误码 | `cdp-gateway.mjs:372-375` |
| 8 | P3 | 注释"Replay is ordered by target ID"不成立；文件名与职责不符 | `ensure-hidden-page.mjs:159`，文件名 |
| 9 | 流程 | 无人评审就合并；验证基于 `bac25ad`，而合并的是 `70404ba`；CI 不跑测试；CI 相关提交是先加后删的噪音 | MR 流程 |

### 问题 1（P0）：线上零页面不生效，跨仓契约没对齐

**现象**

- `proxyHttp` 只有在 `x-omp-cdp-new-tab === "1"` 时才跳过补页：

  ```js
  if (request.method === "GET" && DISCOVERY_PATHS.has(pathname) && newTab !== "1") {
  	await ensureClientPage();
  ```

- OMP 侧代码（oh-my-pi `feat/browser-use-tab`，`attach.ts:108`、`desktop-cdp.ts:17`）只在下面条件成立时才发这个头：

  ```ts
  if (cdpUrl === DESKTOP_CDP_URL && cfgBrowserDesktopSkipStartupPage.get(settings)) {
  	return { kind: "connected", cdpUrl, desktopSkipStartupPage: true };
  }
  ```

  也就是说，触发条件是 `browser.desktopSkipStartupPage: true`，并且 cdpUrl 必须**严格等于** `http://127.0.0.1:9222`。
- 但 MR 描述的"部署条件"写的是"启用现有的 `browser.cdpNewTab: true` 配置"。
- `beta/mico-sandbox` 当前代码里搜不到 `X-OMP-CDP-New-Tab`，!257 仍处于 opened。

**影响**

- 在 OMP !257 合并并下发 `desktopSkipStartupPage: true` 之前，所有请求都会走兼容补页分支，Chromium 冷启动后照样有一个 `chrome://newtab/`。
- 如果线上已经按 MR 描述打开了 `cdpNewTab: true`，OMP 还会再主动建一个任务页，**这正是 MR 想修的"多一个空白 tab"**。实验 B 已复现。
- 反过来，如果先在 OMP 打开 `desktopSkipStartupPage`，而桌面镜像还是旧版（不认识这个头，冷启动必补页），也只是退化成旧行为，不会出错。所以发布顺序上**桌面镜像先发是安全的**，但必须把 OMP 侧的配置名写对。

**修改建议**

1. 更正 MR 描述和 README 的"部署条件"：把配置名改为 `browser.desktopSkipStartupPage: true`（OMP bootstrap 会同时写 `cdpNewTab: true`），并注明 cdpUrl 必须是 `http://127.0.0.1:9222`（带尾斜杠没关系，OMP 会去掉；但写成 `localhost` 不会命中）。
2. 写清楚发布顺序：desktop-base-img 先发 → oh-my-pi !257 合并 → 下发配置。在 OMP 配置生效之前，**不要单独打开 `cdpNewTab`**。
3. 在网关的兼容分支里加日志，方便观察线上还有多少不带标记的流量，以后据此删除兼容分支：

```diff
 function ensureClientPage() {
 	provisioningPage ??= (async () => {
 		try {
 			if (await hasPageTarget()) return;
+			log("attach-only CDP discovery without X-OMP-CDP-New-Tab, creating a compatibility page");
 			const url = `${CDP_INTERNAL_URL}/json/new?${encodeURIComponent("chrome://newtab/")}`;
```

### 问题 2（P1）：文档和描述与代码不一致

- `70404ba chore: restore desktop Dockerfile and README` 把 `45d3a5a` 写好的文档整段回退了。当前 README 写的是"拉起后补一个屏幕外后台页面，保证 `/json/list` 可枚举"，Dockerfile 注释是"拉起后补一个屏幕外页面，让 CDP 可被 attach；由 cdp-gateway.mjs / omp-chrome 调用"。这两句话都不对：现在不存在屏幕外页面，默认也不补页。
- README 的文件表里没有列出新增的 `window-presentation.test.mjs`、`browser-startup.integration.test.mjs`，`X-OMP-CDP-New-Tab` 这个协议也没有任何文档说明。
- MR 描述第一条写着"移除 … 旧客户端的占位页分支"，以及"仅依赖接管已有页的客户端在零页面冷启动时会收到 `No page targets available`"。这是 `bac25ad` 时的行为。`45d3a5a` 改成了按请求头分流，旧客户端仍然能拿到补页。

**修改建议**：README 恢复 `45d3a5a` 的说明，并补上配置名：

```diff
-| `cdp-gateway.mjs` + `cdp-gateway.test.mjs` | 按需 CDP 网关：监听对外 `9222`，首个连接到来才拉起 Chromium（内部 `9223`）；… |
-| `ensure-hidden-page.mjs` + `ensure-hidden-page.test.mjs` | 拉起后补一个屏幕外后台页面，保证 `/json/list` 可枚举（由 `cdp-gateway.mjs` 调用）+ 单测。… |
+| `cdp-gateway.mjs` + `cdp-gateway.test.mjs` + `browser-startup.integration.test.mjs` | 按需 CDP 网关：监听对外 `9222`，收到 CDP 请求才拉起 Chromium（内部 `9223`）；独立巡检按「无连接 且 无可见窗口」状态驱动回收（优先 CDP `Browser.close`，信号兜底）。`.test.mjs` 不进镜像 |
+| `ensure-hidden-page.mjs` + `ensure-hidden-page.test.mjs` + `window-presentation.test.mjs` | 在后台呈现由 CDP 唤起的 Chromium 的首个窗口；Dock / `omp-chrome --show` 手动打开时可补页并铺满。`.test.mjs` 不进镜像 |
+
+CDP HTTP 发现和 WebSocket 共用 `127.0.0.1:9222`。收到 CDP 请求后，网关通过
+`omp-chrome --cdp-only` 按需启动 Chromium。桌面启动时的 TCP 就绪探测只检查端口，不会拉起 Chromium。
+
+- OMP 配置 `browser.desktopSkipStartupPage: true` 且 `browser.cdpUrl` 为 `http://127.0.0.1:9222` 时，
+  发现请求会带 `X-OMP-CDP-New-Tab: 1`。Chromium 冷启动保持零页面，首个任务页由客户端创建。
+- 没有标记的发现请求（`/json`、`/json/list`、`/json/version`）沿用旧版 OMP 的接管方式：没有页面时先补一个 `chrome://newtab/`，并发请求共享同一次补页。
+
+两种方式共用同一个 Chromium 和登录态。首窗最大化在后台进行，从 Dock 手动启动仍然直接显示窗口。
```

```diff
-# 拉起后补一个屏幕外页面，让 CDP 可被 attach；由 cdp-gateway.mjs / omp-chrome 调用。
+# 窗口呈现：网关冷启动后在后台最大化首窗；omp-chrome --show 手动开窗时可补页。
 COPY ensure-hidden-page.mjs          /usr/local/lib/omp-runtime/desktop/ensure-hidden-page.mjs
```

### 问题 3（P1）：首窗呈现 10 秒硬超时，失败没有任何痕迹

**现象**

- `FIRST_WINDOW_TIMEOUT_MS = 10000` 是从 CDP 端口就绪开始算的，覆盖了"客户端发现 → 建 WS → `Target.createTarget`"这一整段。OMP 在冷启动、机器负载高，或者用户第一轮只做发现、过一会儿才打开页面时，都可能超过 10 秒。
- 超时后，`discoverFirstPages` 返回空数组，函数在 `if (!targetIds.length || lifetime.aborted) return;` 直接返回，**不抛异常**；网关的 `.catch` 永远收不到，所以一行日志都没有。
- 进程归属不匹配（`processInfo` 里没有 `browserPid`）时同样是静默返回。比如 Chromium 包装脚本不是 `exec` 而是 fork 出来的，就会出现这种情况，首窗永远不会最大化，也无从排查。
- 冷启动用的 `--start-maximized` 对后来通过 CDP 创建的窗口不生效。实验 A 中窗口最终是 `normal`。

**修改建议**：观察器直连内部 9223，不占网关的连接计数，Chromium 被回收时也会通过 `browserLifetime` 自动取消，所以可以放宽超时、让它可配置，并且把"跳过"和"超时"都打出日志：

```diff
-const FIRST_WINDOW_TIMEOUT_MS = 10000;
+// Bound by the browser lifetime; this only caps a client that never opens a page.
+const FIRST_WINDOW_TIMEOUT_MS = Number(process.env.OMP_FIRST_WINDOW_TIMEOUT_MS || 60000);
```

```diff
 		const { processInfo } = await request(ws, nextId++, "SystemInfo.getProcessInfo", undefined, lifetime);
-		if (!processInfo?.some(process => process.type === "browser" && process.id === browserPid)) return;
+		if (!processInfo?.some(process => process.type === "browser" && process.id === browserPid)) {
+			return "foreign-browser";
+		}
 		const targetIds = await discoverFirstPages(ws, nextId++, lifetime);
-		if (!targetIds.length || lifetime.aborted) return;
+		if (!targetIds.length) {
+			if (timeout.aborted && !signal?.aborted) {
+				throw new Error(`no page target within ${FIRST_WINDOW_TIMEOUT_MS}ms, first window left unmaximized`);
+			}
+			return "no-page";
+		}
+		if (lifetime.aborted) return "aborted";
```

网关一侧：

```diff
 					void presentFirstChromeWindow(CDP_INTERNAL_URL, {
 						browserPid: child.pid, signal: browserLifetime.signal,
-					}).catch(error => {
+					}).then(result => {
+						if (result === "foreign-browser") log("first window owned by another launcher, skipped presentation");
+					}, error => {
 						if (!browserLifetime.signal.aborted) log(`could not present Chromium's first window: ${error.message}`);
 					});
```

另外，建议在 `window-presentation.test.mjs` 里补一个用例："超时后有可观测的错误，而且不影响 CDP 转发"。

### 问题 4（P2）：不带标记的 `/json/version` 也补页，可能让 Chromium 常驻

- `DISCOVERY_PATHS` 包含 `/json/version`。任何不带标记的探测，比如其他工具用 puppeteer 的 `browserURL`、运维脚本或监控对 9222 做健康检查，都会**冷启动 Chromium 并补一个 `chrome://newtab/`**。
- `idleTick` 把"存在 page target"当作"有可见窗口"，所以这个补出来的页面会让 Chromium 一直不被回收，抵消了按需网关的内存收益。
- 这是旧行为的延续，不算新回归。但现在已经有了标记机制，可以借这个机会收紧。旧版 OMP 依赖 `/json/version` 触发补页，所以**不能直接删掉**。建议：
  1. 先按问题 1 加日志，统计不带标记的流量来源（可以加上 `user-agent`）。
  2. OMP !257 全量上线后，把 `/json/version` 移出补页路径，或者整个移除 `ensureClientPage`。
  3. 在 `start-desktop.sh` 和 README 里注明：9222 上禁止做 HTTP 健康检查，只允许 TCP 探测。

### 问题 5（P2）：补页的页面探测超时太短、失败不重试

- `hasPageTarget()` 的超时是 1 秒，这个值原本是给 `idleTick` 巡检用的；`ensureClientPage` 也复用了它。Chromium 刚就绪时，`/json/list` 的首次响应可能超过 1 秒，探测失败后 `ensureClientPage` 只打一行日志就继续转发，旧客户端随后会等待约 10 秒，最后报 `No page targets available`。
- 旧实现 `ensureHiddenPage` 的超时是 3 秒。

**修改建议**：

```diff
-async function hasPageTarget() {
-	const res = await fetch(`${CDP_INTERNAL_URL}/json/list`, { signal: AbortSignal.timeout(1000) });
+async function hasPageTarget(timeoutMs = 1000) {
+	const res = await fetch(`${CDP_INTERNAL_URL}/json/list`, { signal: AbortSignal.timeout(timeoutMs) });
```

```diff
-			if (await hasPageTarget()) return;
+			if (await hasPageTarget(3000)) return;
```

### 问题 6（P2）：启动器提前失败时白等 20 秒

`omp-chrome` 在 fcitx5 未就绪（`exit 1`）或找不到 chromium 时会立刻退出，但 `ensureChrome` 仍然轮询到 `UPSTREAM_READY_TIMEOUT_MS`（20 秒）才返回 502，日志里也只有一句 `did not become ready in time`。`--cdp-only` 遇到"进程已在"时以 0 退出，属于正常情况，必须继续轮询。

```diff
 		const browserLifetime = new AbortController();
-		child.once("exit", () => browserLifetime.abort());
+		let launcherExit = null;
+		child.once("exit", (code, signal) => {
+			launcherExit = { code, signal };
+			browserLifetime.abort();
+		});
 ...
 		while (Date.now() < deadline) {
 			if (await upstreamReachable()) {
 				...
 				return;
 			}
+			// exit 0 = another launcher already owns the profile; keep waiting for its CDP.
+			if (launcherExit && launcherExit.code !== 0) {
+				throw new Error(`chrome launcher exited early (code=${launcherExit.code}, signal=${launcherExit.signal})`);
+			}
 			await delay(200);
 		}
```

### 问题 7（P3）：WS 升级失败时直接断开

`proxyUpgrade` 在 `ensureChrome` 失败时直接 `socket.destroy()`，客户端只能看到 `socket hang up`。建议先写一个 502 响应再断开，和 HTTP 路径保持一致：

```diff
 	} catch (error) {
 		log(`cannot upgrade CDP connection: ${error.message}`);
-		socket.destroy();
+		if (socket.writable) socket.end("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
+		else socket.destroy();
 	}
```

### 问题 8（P3）：注释和命名

- `ensure-hidden-page.mjs:159` 的注释是 "Replay is ordered by target ID. Chromium assigns window session IDs in creation order."。Chromium 的 targetId 是随机的 32 位十六进制串，不代表创建顺序；代码实际是按 `windowId` 排序的，这样做是对的。建议把注释改为 "Replay order is unspecified; windowId increases in creation order, so the smallest one is the first window."。
- 这个文件已经不负责"补隐藏页"了，建议在后续 MR 里改名为 `chrome-window.mjs`。需要同步修改 `Dockerfile` 的 COPY 和自检（第 120、285 行）、`omp-chrome:49-50`，以及 `cdp-gateway.mjs` 的 import。

### 问题 9（流程）

- MR 没有 reviewer、没有 approval、没有任何评论就合并了。
- MR 描述里的验证基于 `bac25ad`，而之后的 `45d3a5a` 对网关做了实质性重写（cdp-gateway.mjs 改动 155 行，引入按请求头分流），描述没有同步更新。
- `3d8a538 / d98d2d8 / 782c0ca` 先加后删 CI 测试镜像，`70404ba` 回退文档。这些提交应该在合并前 squash 掉，或者干脆不进入主分支。
- `.gitlab-ci.yml` 只有 kaniko 构建，**一个测试都不跑**。建议加一个 `test` stage，镜像用 node:22，执行 `node --test cdp-gateway.test.mjs ensure-hidden-page.test.mjs window-presentation.test.mjs omp-chrome.test.mjs merge-chromium-policies.test.mjs`；integration 测试需要 chromium，可以先设为 `allow_failure: true`。
- 发布 `desktop-*` tag 之前，需要补上 MR 中标为"待验证"的 Linux sidecar、Dock、noVNC 端到端回归，重点验证：Dock 和 CDP 并发启动时的窗口归属、手动关窗后能否回收、多个 OMP 会话并发时的 tab 数量。

## 5. 做得好的地方

- **CDP 流量不再被窗口操作阻塞**：首窗呈现改为 `void` 后台任务，有 `AbortSignal` 贯穿全程，Chromium 退出会自动取消；"窗口查询无响应时仍能转发"也有测试覆盖。
- **TCP 就绪探测不再拉起 Chromium**：改成 HTTP 服务后，只有真正的 HTTP 或 WS 请求才会触发启动，`start-desktop.sh` 的端口探测不再有副作用。
- **进程归属校验**：通过 `SystemInfo.getProcessInfo` 比对 browser pid，避免 Dock 并发启动时误改用户手动打开的窗口。
- **首窗选择稳健**：利用 `setDiscoverTargets` 回放已有页面，处理了"客户端先于观察器建页"的情况，`getWindowForTarget` 也有重试。
- `omp-chrome` 删掉了无效的 `ext_args` 代码，补了 `/proc/*/cmdline` 不可读的保护，profile 和 flag 路径可由环境变量覆盖，方便测试。
- 测试质量高：mock Chromium 和真实 Chromium 双层覆盖，取消、关闭、乱序回放等边界场景都有用例。

## 6. 后续行动建议（按优先级）

| 优先级 | 动作 | 建议负责方 |
| --- | --- | --- |
| P0 | 更正部署条件为 `browser.desktopSkipStartupPage`，明确发布顺序；在 OMP !257 合并前不要单独打开 `cdpNewTab` | MR 作者 + OMP !257 作者 |
| P1 | 修正 README 和 Dockerfile 注释（问题 2） | MR 作者 |
| P1 | 首窗超时可配置，跳过和超时都打日志（问题 3） | MR 作者 |
| P2 | 兼容补页加日志；补页探测改为 3 秒；启动器提前失败时快速返回（问题 4、5、6） | MR 作者 |
| P2 | CI 增加测试 stage；补齐 Linux sidecar、Dock、noVNC 端到端回归后再打 tag | 仓库维护者 |
| P3 | 修正 WS 失败响应、注释，文件改名（问题 7、8） | 后续清理 |
