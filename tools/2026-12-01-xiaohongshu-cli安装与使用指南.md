# xiaohongshu-cli 安装与使用指南

> 日期：2026-12-01 ｜ 版本：`xiaohongshu-cli 0.6.4` ｜ 命令名：`xhs`
>
> 项目地址：<https://github.com/jackwener/xiaohongshu-cli> ｜ License：Apache-2.0
> 同类工具见 [bilibili-cli 安装与使用指南](2026-12-01-bilibili-cli安装与使用指南.md)

`xiaohongshu-cli` 是一个在终端里操作小红书的命令行工具，走逆向出来的 Web API。搜索笔记、读正文和评论、点赞收藏评论、发布图文笔记、看通知，都可以在命令行完成，也可以把结果输出成 YAML/JSON 交给脚本或 AI Agent 处理。

## 1. 功能概览

| 能力 | 命令 |
| --- | --- |
| 认证 | `login` / `logout` / `status` / `whoami` |
| 搜索 | `search`（笔记）、`search-user`（用户）、`topics`（话题） |
| 阅读 | `read` / `comments` / `sub-comments` / `user` / `user-posts` |
| 发现 | `feed`（推荐流）、`hot`（分类热门） |
| 社交 | `follow` / `unfollow` / `favorites` / `likes` |
| 互动 | `like` / `favorite` / `unfavorite` / `comment` / `reply` / `delete-comment` |
| 创作者 | `post`（发图文笔记）/ `my-notes` / `delete` |
| 通知 | `unread` / `notifications` |

几个不太显眼但很好用的设计：

- **短索引**：任何列表命令之后，直接用 `xhs read 1`、`xhs like 2` 操作第 N 条，不用复制 note_id。
- **URL 直读**：粘贴浏览器地址栏的完整链接（带 `xsec_token`）就能读，免去取 token 的麻烦。
- **结构化输出**：所有查询命令都支持 `--yaml` / `--json`；stdout 不是 TTY 时默认输出 YAML。
- **反风控内置**：请求间有高斯抖动延迟、验证码自动冷却、指数退避重试。

## 2. 安装

### 2.1 标准安装（推荐）

```bash
# uv tool：独立环境，不污染系统 Python
uv tool install xiaohongshu-cli

# 或者 pipx
pipx install xiaohongshu-cli

# 确认
xhs --version
```

升级：

```bash
uv tool upgrade xiaohongshu-cli
# 或 pipx upgrade xiaohongshu-cli
```

> **提示**：这个项目对 API 变动比较敏感，建议定期升级，否则容易出现莫名其妙的调用失败。

### 2.2 从源码安装

```bash
git clone git@github.com:jackwener/xiaohongshu-cli.git
cd xiaohongshu-cli
uv sync          # 生成 .venv
uv run xhs --version
```

跑测试：

```bash
uv run pytest tests/ -v                                          # 全量
uv run pytest tests/ -v -m "not smoke"                           # 单测（不需要 Cookie）
uv run pytest tests/ -v -m smoke                                 # 冒烟（需要 Cookie）
uv run ruff check .
```

### 2.3 本机安装位置的坑（无 `/usr/local` 写权限时）

`uv tool` 默认装到 `UV_TOOL_DIR` / `UV_TOOL_BIN_DIR` 指定的目录。如果这两个变量指向 `/usr/local/...` 而当前用户没有写权限，`uv tool install` 会失败。本机就是这个情况，改为显式指定用户目录：

```bash
UV_TOOL_DIR=$HOME/.local/share/uv/tools \
UV_TOOL_BIN_DIR=$HOME/.local/bin \
uv tool install xiaohongshu-cli
```

之后 `uv tool list` / `uv tool upgrade` 也要带上同样的环境变量，否则会看不到已装的工具：

```bash
UV_TOOL_DIR=$HOME/.local/share/uv/tools uv tool list
```

## 3. 登录与认证

### 3.1 三种认证方式

1. **已保存 Cookie** — 从 `~/.xiaohongshu-cli/cookies.json` 加载
2. **浏览器 Cookie** — 自动检测本机浏览器并提取（Chrome、Arc、Edge、Firefox、Safari、Brave、Chromium、Opera、Vivaldi 等）
3. **扫码登录** — `xhs login --qrcode`，终端显示二维码，用小红书 App 扫

```bash
xhs login                          # 自动遍历已装浏览器，取第一个有效 Cookie
xhs login --cookie-source chrome   # 指定浏览器
xhs login --qrcode                 # 浏览器辅助扫码，终端出二维码

xhs status                         # 检查登录状态
xhs whoami                         # 详细资料（等级、粉丝、获赞等）
xhs whoami --json                  # 结构化输出
xhs logout                         # 清除本地 Cookie
```

### 3.2 Cookie 有效期

保存的 Cookie 默认 **7 天**有效。超期后客户端会自动尝试从浏览器重新提取；如果提取失败，就带着警告继续用现有 Cookie。其他需要认证的命令在 session 过期时也会自动重试一次。

### 3.3 依赖文件

| 路径 | 用途 |
| --- | --- |
| `~/.xiaohongshu-cli/cookies.json` | 登录 Cookie |
| `~/.xiaohongshu-cli/index_cache.json` | 短索引缓存（最近一次列表） |

## 4. 常用命令速查

### 4.1 搜索

```bash
xhs search "美食"                    # 搜笔记
xhs search "旅行" --sort popular     # 排序：general / popular / latest
xhs search "穿搭" --type video       # 类型：all / video / image
xhs search "AI" --page 2             # 翻页

xhs search-user "用户名"             # 搜用户
xhs topics "美食"                    # 搜话题 / hashtag
```

### 4.2 读笔记与评论

```bash
xhs read 1                           # 读最近一次列表的第 1 条
xhs read <note_id>                   # 按 note_id 读
xhs read "https://www.xiaohongshu.com/explore/xxx?xsec_token=yyy"   # 按完整 URL 读

xhs comments 1                       # 看第 1 条的评论
xhs comments "<url>"                 # 粘贴 URL，顺带缓存 xsec_token
xhs comments "<url>" --all           # 自动翻页取全部评论
xhs comments "<url>" --all --json    # 全部评论输出 JSON
xhs comments <note_id> --xsec-token T
xhs comments <note_id> --cursor X    # 用游标翻页

xhs sub-comments <note_id> <cmt_id>  # 看某条评论的回复

xhs user <user_id>                   # 用户主页
xhs user-posts <user_id>             # 用户发布的笔记
xhs user-posts <user_id> --cursor X  # 游标翻页
```

### 4.3 发现

```bash
xhs feed                             # 推荐流
xhs hot                              # 热门（默认 food）
xhs hot -c travel                    # 按分类
```

`hot` 的分类可选值：`fashion`、`food`、`cosmetics`、`movie`、`career`、`love`、`home`、`gaming`、`travel`、`fitness`。

### 4.4 短索引（省掉复制 ID）

执行过 `search` / `feed` / `hot` / `user-posts` / `favorites` / `likes` / `my-notes` 任意一个列表命令后，CLI 会把这份有序列表存进 `index_cache.json`，之后直接用序号操作：

```bash
xhs search "露营"
xhs read 1          # 读第 1 条
xhs comments 2      # 看第 2 条的评论
xhs like 3          # 点赞第 3 条
xhs favorite 3      # 收藏第 3 条
xhs comment 1 -c "好赞！"
xhs reply 1 --comment-id X -c "谢谢"
```

列表为空时会清空索引缓存，避免误用旧结果。**注意索引只保留最近一次列表**，跑了新的列表命令后旧序号就失效了。

### 4.5 社交与互动

```bash
xhs favorites                        # 我的收藏
xhs favorites <user_id>              # 别人的收藏
xhs likes                            # 我的点赞
xhs likes <user_id>                  # 别人的点赞

xhs follow <user_id>
xhs unfollow <user_id>

xhs like <note_id>                   # 点赞
xhs like <note_id> --undo            # 取消点赞
xhs favorite <note_id>               # 收藏
xhs unfavorite <note_id>             # 取消收藏

xhs comment <note_id> -c "好棒！"
xhs reply <note_id> --comment-id X -c "谢谢"
xhs delete-comment <note_id> <cmt_id>   # 删自己的评论
```

### 4.6 创作者

```bash
xhs my-notes                         # 我的笔记列表
xhs my-notes --page 1                # 翻页

xhs post --title "标题" --body "正文" --images a.jpg
xhs post --title "标题" --body "正文" \
         --images a.jpg --images b.jpg \
         --topic "露营" --topic "户外"      # --images / --topic 都可重复
xhs post --title "标题" --body "正文" --images a.jpg --private   # 仅自己可见

xhs delete <note_id>                 # 删笔记（有确认）
xhs delete <note_id> -y              # 跳过确认
```

`post` 的两个细节：

- **话题**：`--topic` 可重复，同时正文里的 `#话题` 也会被解析出来，两者合并去重（保留顺序），最多取 10 个；每个话题会先走 `search_topics` 解析成真实话题 ID 再挂上去。
- **`--private`**：发布为私密笔记。

### 4.7 通知

```bash
xhs unread                           # 未读数
xhs notifications                    # 评论和 @
xhs notifications --type likes       # 赞和收藏
xhs notifications --type connections # 新增关注
xhs notifications --num 20 --cursor X   # 每页条数 + 游标翻页
```

## 5. 结构化输出

所有 `--json` / `--yaml` 输出都用统一 envelope（详见项目里的 `SCHEMA.md`）：

```yaml
ok: true
schema_version: "1"
data: { ... }
```

规则：

- stdout **不是 TTY**（被管道接走、或由 Agent 调用）时，**默认输出 YAML**。
- 需要覆盖默认时用环境变量 `OUTPUT`：`json` / `yaml` / `rich` / `auto`（默认 `auto`）。
- 交给 AI Agent 时优先 `--yaml`，通常比格式化 JSON 更省 token；只在配合 `jq` 或下游强制 JSON 时才用 `--json`。

```bash
xhs search "露营" --yaml | yq '.data.items[0].title'
xhs whoami --json | jq '.data.fans'
```

## 6. 作为 AI Agent Skill 使用

项目自带 `SKILL.md`，让 Agent 自己学会怎么调用。

```bash
# 推荐：Skills CLI
npx skills add jackwener/xiaohongshu-cli

# 常用参数
#   -g                  全局安装（用户级，跨项目共享）
#   -a claude-code      指定目标 Agent
#   -y                  非交互模式

# 手动安装
mkdir -p .agents/skills
git clone git@github.com:jackwener/xiaohongshu-cli.git .agents/skills/xiaohongshu-cli
```

> ClawHub / OpenClaw 的安装方式已废弃，不要用。

## 7. 反风控与限流

小红书风控比较严，这个 CLI 内置了几层缓解措施，也意味着**它本来就跑不快**：

| 机制 | 说明 |
| --- | --- |
| 高斯抖动 | 请求间隔用截断高斯分布（约 1–1.5s），不是固定间隔 |
| 随机长停顿 | 约 5% 的请求额外停 2–5 秒，模拟阅读行为 |
| 自动重试 | HTTP 429/5xx 和网络错误走指数退避，最多 3 次 |
| 指纹一致性 | UA、`sec-ch-ua`、`sec-ch-ua-platform` 统一为 macOS Chrome |
| Session 级身份 | GPU、屏幕分辨率、CPU 核数等硬件指纹一次生成、整轮复用 |
| 验证码冷却 | 触发 461/471 后自动 5→10→20→30 秒递增退避，并永久加倍请求延迟 |
| 请求签名 | 所有 API 带 `x-s` / `x-s-common` / `x-t` 签名 |

所以「请求较慢」是设计如此。**不要**试图去掉延迟并发跑，那会直接把账号和 IP 推向验证码 / 封禁。

## 8. 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `OUTPUT` | `auto` | 输出格式：`json` / `yaml` / `rich` / `auto`（非 TTY 时 `auto` → YAML） |

## 9. 常见问题

| 报错 / 现象 | 处理 |
| --- | --- |
| `NoCookieError: No 'a1' cookie found` | 先在浏览器打开 <https://www.xiaohongshu.com/> 并登录，再执行 `xhs login` |
| `NeedVerifyError: Captcha required` | 触发验证码。到浏览器里完成验证后重试 |
| `IpBlockedError: IP blocked by XHS` | IP 被限。换网络（手机热点 / VPN） |
| `SessionExpiredError: Session expired` | Cookie 过期，`xhs login` 刷新 |
| 请求很慢 | 正常，是内置抖动延迟，见第 7 节 |
| `xhs read 1` 打开了错的笔记 | 短索引只保留最近一次列表，中间跑过别的列表命令就失效了，重新搜一次 |

## 10. 命令一览

```
comment         给笔记发评论
comments        看笔记评论（支持 ID / URL / 短索引）
delete          删除笔记
delete-comment  删除自己发的评论
favorite        收藏笔记
favorites       收藏列表
feed            推荐流
follow          关注用户
hot             分类热门
like            点赞 / 取消点赞
login           登录
logout          登出并清 Cookie
my-notes        我的笔记
notifications   通知
post            发布图文笔记
read            读笔记（支持 ID / URL / 短索引）
reply           回复评论
search          搜笔记
search-user     搜用户
status          登录状态
sub-comments    看评论的回复
topics          搜话题
unfavorite      取消收藏
unfollow        取消关注
unread          未读数
user            用户主页
user-posts      用户的笔记
whoami          当前用户详细资料
```

全局选项：`--version`、`-v / --verbose`（调试日志）、`--cookie-source <browser>`（指定浏览器）。
