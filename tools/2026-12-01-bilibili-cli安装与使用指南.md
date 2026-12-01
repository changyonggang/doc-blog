# bilibili-cli 安装与使用指南

> 日期：2026-12-01 ｜ 版本：`bilibili-cli 0.6.2` ｜ 命令名：`bili`
>
> 项目地址：<https://github.com/jackwener/bilibili-cli> ｜ License：Apache-2.0
> 同类工具见 [xiaohongshu-cli 安装与使用指南](2026-12-01-xiaohongshu-cli安装与使用指南.md)

`bilibili-cli` 是一个在终端里逛 B 站的命令行工具。看视频详情和字幕、拉 AI 总结、翻评论和相关推荐、查 UP 主、刷热门和排行榜、看收藏夹和观看历史、点赞投币一键三连，还能把视频音频切分成 ASR 可用的 WAV 片段。

## 1. 功能概览

| 能力 | 命令 |
| --- | --- |
| 登录 | `login` / `logout` / `status` / `whoami` |
| 视频 | `video`（详情、字幕、AI 总结、评论、相关推荐） |
| 音频 | `audio`（下载并切分 WAV） |
| 用户 | `user` / `user-videos` / `following` / `unfollow` |
| 搜索 | `search`（用户或视频） |
| 发现 | `hot` / `rank` |
| 动态 | `feed` / `my-dynamics` / `dynamic-post` / `dynamic-delete` |
| 收藏 | `favorites` / `watch-later` / `history` |
| 互动 | `like` / `coin` / `triple` |

几个值得注意的设计：

- **`BV_OR_URL` 通吃**：大部分视频命令既收 `BV1xxx`，也收完整分享链接。
- **字幕优先**：要总结一个视频，先拉字幕，比 AI 总结更可靠也更省。
- **结构化输出**：主要查询命令支持 `--yaml` / `--json`，且 payload 在命令层做过规范化，不会直接吐上游 SDK 的原始结构。
- **大部分命令无需登录**：只有字幕、收藏夹、稍后再看、历史、动态、互动需要登录。

## 2. 安装

### 2.1 标准安装（推荐）

```bash
# uv tool：独立环境，不污染系统 Python
uv tool install bilibili-cli

# 或者 pipx
pipx install bilibili-cli

# 需要音频提取功能的话，装 audio 可选依赖组（即 av）
uv tool install "bilibili-cli[audio]"

# 确认
bili --version
```

> **注意**：`bili audio` 依赖可选依赖组 `audio`。不装它的话，`bili audio` 会因为缺少 `av` 而失败，其他命令不受影响。

升级：

```bash
uv tool upgrade bilibili-cli
# 或 pipx upgrade bilibili-cli
```

> **提示**：建议定期升级，避免因版本过旧导致 API 调用异常。

### 2.2 从源码安装

```bash
git clone git@github.com:jackwener/bilibili-cli.git
cd bilibili-cli
uv sync                       # 生成 .venv
uv run bili --version

# 需要音频功能
uv sync --extra audio
```

开发环境验证：

```bash
uv sync --extra dev
uv run pytest -q
uv run ruff check .
uv run python -m mypy bili_cli
```

如果项目目录被移动过、旧的 virtualenv wrapper 失效，重新同步一次：

```bash
uv sync --extra dev --reinstall
```

### 2.3 本机安装位置的坑（无 `/usr/local` 写权限时）

`uv tool` 默认装到 `UV_TOOL_DIR` / `UV_TOOL_BIN_DIR` 指定的目录。如果这两个变量指向 `/usr/local/...` 而当前用户没有写权限，`uv tool install` 会失败。本机就是这个情况，改为显式指定用户目录：

```bash
UV_TOOL_DIR=$HOME/.local/share/uv/tools \
UV_TOOL_BIN_DIR=$HOME/.local/bin \
uv tool install "bilibili-cli[audio]"
```

之后 `uv tool list` / `uv tool upgrade` 也要带上同样的环境变量，否则会看不到已装的工具：

```bash
UV_TOOL_DIR=$HOME/.local/share/uv/tools uv tool list
```

## 3. 登录与认证

### 3.1 三级认证策略

1. **已保存凭证** — 从 `~/.bilibili-cli/credential.json` 加载
2. **浏览器 Cookie** — 自动从 Chrome、Firefox、Edge、Brave 提取
3. **扫码登录** — `bili login` 在终端显示二维码

```bash
bili login            # 扫码登录
bili status           # 检查登录状态（已登录 exit 0，否则 exit 1）
bili status --yaml    # 结构化认证状态
bili whoami           # 个人信息（等级、硬币、粉丝数等）
bili whoami --yaml
bili logout           # 注销并清除凭证
```

`bili status` 的退出码很适合写进脚本做前置检查：

```bash
bili status || { echo "未登录，请先 bili login"; exit 1; }
```

### 3.2 哪些命令需要登录

| 类别 | 是否需要登录 |
| --- | --- |
| `video` 基本详情、`search`、`hot`、`rank`、`user`、`user-videos` | 不需要 |
| `video --subtitle`（字幕） | 需要 |
| `favorites`、`watch-later`、`history`、`following` | 需要 |
| `feed`、`my-dynamics` | 需要 |
| `like`、`coin`、`triple`、`unfollow`、`dynamic-post`、`dynamic-delete` | 需要，且**要求可写凭证** |

**可写凭证**指的是 Cookie 里包含 `bili_jct`。缺少它会报「当前登录凭证不支持写操作」，此时要 `bili login` 重新授权。

凭证校验逻辑：过期 Cookie 会自动清掉；如果只是临时网络抖动，不会误清本地凭证，会以 best-effort 继续用。

### 3.3 依赖文件

| 路径 | 用途 |
| --- | --- |
| `~/.bilibili-cli/credential.json` | 登录凭证 |

## 4. 常用命令速查

### 4.1 视频

```bash
bili video BV1ABcsztEcY                          # 基本详情
bili video BV1ABcsztEcY --subtitle               # 带字幕（纯文本）
bili video BV1ABcsztEcY --subtitle-timeline      # 带时间线的字幕
bili video BV1ABcsztEcY -st --subtitle-format srt   # 导出 SRT
bili video BV1ABcsztEcY --ai                     # AI 总结
bili video BV1ABcsztEcY --comments               # 热门评论
bili video BV1ABcsztEcY --related                # 相关推荐
bili video BV1ABcsztEcY --subtitle-timeline --comments --json   # 一次要多项，都进 payload
bili video "https://www.bilibili.com/video/BV1ABcsztEcY"        # 直接贴 URL
```

`video` 的选项一览：

| 选项 | 说明 |
| --- | --- |
| `-s, --subtitle` | 显示字幕内容 |
| `-st, --subtitle-timeline` | 显示带时间线的字幕 |
| `--subtitle-format [timeline\|srt]` | 字幕格式 |
| `-c, --comments` | 显示评论 |
| `--ai` | 显示 AI 总结 |
| `-r, --related` | 显示相关推荐 |
| `--json` / `--yaml` | 结构化输出 |

### 4.2 搜索与发现

```bash
bili search "关键词"                       # 搜用户（默认 --type user）
bili search "关键词" --type video --max 5  # 搜视频，前 5 条
bili search "关键词" --page 2              # 翻页

bili hot                                   # 热门视频
bili hot --page 2 --max 10                 # 第 2 页，前 10 条

bili rank                                  # 全站排行榜（默认 3 日）
bili rank --day 7 --max 30                 # 7 日榜，前 30 条
```

默认条数：`search`、`hot`、`rank` 都是 `--max 20`（`search`/`hot` 还可用 `-n`、`hot`/`rank` 的页码可用 `-p`）。`rank` 的 `--day` 只接受 `3` 或 `7`。

### 4.3 用户

```bash
bili user 946974                 # 按 UID 查
bili user "影视飓风"              # 按用户名查（取第一个匹配）
bili user-videos 946974          # 视频列表（默认前 10 条）
bili user-videos 946974 --max 20
bili following                   # 我的关注列表
bili unfollow 946974             # 取关（按 UID）
```

`user` / `user-videos` 的参数都是 `UID_OR_NAME`：纯数字当 UID，否则按用户名搜索并取第一个匹配。

### 4.4 动态

```bash
bili feed                            # 关注的人的动态时间线
bili feed --offset 1234567890        # 用上一页返回的 next_offset/offset 翻页
bili my-dynamics                     # 我发布的动态
bili dynamic-post "抽个奖，明天开奖"   # 发文字动态
bili dynamic-delete 123456789012345678   # 删一条动态
```

### 4.5 收藏与历史

```bash
bili favorites                     # 列出所有收藏夹
bili favorites <FAV_ID>            # 看某个收藏夹里的视频
bili favorites <FAV_ID> --page 2   # 翻页
bili watch-later                   # 稍后再看
bili history                       # 观看历史
```

`favorites` 不带参数列收藏夹，带 `FAV_ID` 才看内容——这个用法容易记反。

### 4.6 音频提取（需要 `[audio]` 依赖）

```bash
bili audio BV1ABcsztEcY                 # 下载并切分为 25 秒 WAV 片段
bili audio BV1ABcsztEcY --segment 60    # 每段 60 秒
bili audio BV1ABcsztEcY --no-split      # 不切分，存完整 m4a
bili audio BV1ABcsztEcY -o ~/data/      # 自定义输出目录
```

细节：

- 默认输出目录 `/tmp/bilibili-cli/{title}/`
- 切分出来的是 **16kHz 单声道 PCM WAV**，可以直接喂给语音转文字 API
- `--segment` 范围 5–300 秒，默认 25

这也是 README 里推荐的「总结视频」的最后手段——**先试字幕，字幕不行再 AI 总结，最后才动用音频提取 + ASR**。

### 4.7 互动

```bash
bili like BV1ABcsztEcY        # 点赞
bili coin BV1ABcsztEcY        # 投币
bili triple BV1ABcsztEcY      # 一键三连 🎉
bili like BV1ABcsztEcY --json # 写操作结果也可以结构化输出
bili coin BV1ABcsztEcY --yaml
```

## 5. 结构化输出

所有 `--json` / `--yaml` 输出都用统一 envelope（详见项目里的 `SCHEMA.md`）：

```yaml
ok: true
schema_version: "1"
data: { ... }
```

主要命令返回的是**规范化后的 payload**，不是上游 SDK 的原始结构：

| 命令 | payload 结构 |
| --- | --- |
| `video` | `data.video`、`data.subtitle`、`data.ai_summary`、`data.comments`、`data.related`、`data.warnings` |
| `hot` / `rank` | `data.items` |
| `search` | 规范化的用户 / 视频列表 |
| `like` / `coin` / `triple` / `unfollow` | 规范化写操作结果 |

错误码也被细分过，便于脚本分支处理：`not_authenticated`、`permission_denied`、`invalid_input`、`network_error`、`upstream_error`、`not_found`、`rate_limited`、`internal_error`。

输出模式规则：

- stdout **不是 TTY** 时**默认输出 YAML**
- 用 `OUTPUT=yaml|json|rich|auto` 覆盖默认
- 给 AI Agent 用时优先 `--yaml`（比格式化 JSON 省 token，且好解析），只在配合 `jq` 或下游强制 JSON 时用 `--json`

```bash
bili hot --max 5 --yaml | yq '.data.items[0].title'
bili video BV1ABcsztEcY --json | jq '.data.video.duration'
```

## 6. 作为 AI Agent Skill 使用

项目自带 `SKILL.md`，让 Agent 自己学会怎么调用。

```bash
# 推荐：Skills CLI
npx skills add jackwener/bilibili-cli

# 常用参数
#   -g                  全局安装（用户级，跨项目共享）
#   -a claude-code      指定目标 Agent
#   -y                  非交互模式

# 手动安装
mkdir -p .agents/skills
git clone git@github.com:jackwener/bilibili-cli.git .agents/skills/bilibili-cli
```

> ClawHub / OpenClaw 的安装方式已废弃，不要用。

给 Agent 用的几条建议：

- 优先 `--yaml`，配合 `--max` / `--page` / `--offset` 收窄结果集，别把不必要数据塞进上下文
- 要总结视频时，**先拉字幕**（`--subtitle`），字幕通常就是核心内容的第一手来源；只有字幕缺失或明显不足时，再退到 `--ai`、评论或音频提取

## 7. 常见问题

| 报错 / 现象 | 处理 |
| --- | --- |
| `需要登录` / `not_authenticated` | 执行 `bili login` 扫码，或确认已在 Chrome/Firefox/Edge/Brave 登录 bilibili.com |
| `当前登录凭证不支持写操作` | Cookie 缺 `bili_jct`，`bili login` 重新授权 |
| `HTTP 412` / `RateLimitError` | B 站反爬触发，等一会重试，或调小 `--max` |
| `无法提取 BV 号` / `InvalidBvidError` | 检查 BV 号格式，必须是 `BV` + 10 位字母数字 |
| `NetworkError` | 检查网络；走代理的话确认代理能访问目标域名 |
| `bili audio` 报缺 `av` | 没装 audio 可选依赖，重装 `bilibili-cli[audio]`（见 2.1） |
| `bili favorites` 报没权限 | 那个收藏夹是 UP 主的隐私收藏夹，只有 UP 主能看 |

## 8. 命令一览

```
audio           下载视频音频并切分为 ASR-ready WAV 片段
coin            给视频投币
dynamic-delete  删除一条动态
dynamic-post    发布纯文本动态
favorites       浏览收藏夹
feed            动态时间线
following       关注列表
history         观看历史
hot             热门视频
like            点赞视频
login           扫码登录
logout          注销并清凭证
my-dynamics     我发布的动态
rank            全站排行榜
search          搜用户或视频
status          登录状态
triple          一键三连（点赞 + 投币 + 收藏）
unfollow        取消关注（按 UID）
user            UP 主资料
user-videos     UP 主的视频列表
video           视频详情
watch-later     稍后再看
whoami          当前用户详细信息
```

全局选项：`--version`、`-v / --verbose`（调试日志）。
