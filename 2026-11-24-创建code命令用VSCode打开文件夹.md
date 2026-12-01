# 创建 code 命令用 VS Code 打开文件夹

- 日期：2026-11-24
- 需求：创建命令 `code`，可以自动打开 VS Code，例如 `code /home` 即用 VS Code 打开 `/home` 文件夹。

## 环境调研

| 项目 | 结果 |
| --- | --- |
| 桌面版 VS Code | 未安装，系统中原本没有 `code` 命令 |
| code-server（网页版 VS Code） | 4.104.0（VS Code 1.104.0），监听 `127.0.0.1:8200`，`--auth=none` |
| 对外入口 | nginx `/code-server/` → `127.0.0.1:8200`（见 `/opt/gem/nginx/code_server.conf`） |
| 沙箱浏览器 | Chrome，DevTools 端口 `9222`，可通过 `PUT /json/new?<url>` 新开标签页 |
| 集成终端远程 CLI | `/usr/local/code-server-4.104.0/lib/vscode/bin/remote-cli/code-linux.sh` |

code-server 支持通过 URL 参数 `?folder=<绝对路径>` 打开指定文件夹，所以 `code` 命令的核心就是构造这个 URL 并在浏览器中打开。

## 实现

安装位置：`/usr/local/bin/code`（权限 755，所有 shell 的 PATH 中都可用）。

两种工作模式：

1. **VS Code 集成终端内**（存在 `VSCODE_IPC_HOOK_CLI` 环境变量）：直接 `exec` code-server 自带的远程 CLI，支持原生 `code` 的全部参数（`-r`、`-n`、`-g file:line`、`--diff` 等）。
2. **其他终端 / Agent**：把路径转为绝对路径并做 URL 编码，在沙箱浏览器中新开标签页访问 `http://127.0.0.1:8200/?folder=<路径>` 并激活该标签页，同时打印本机地址和沙箱外访问地址（`<沙箱域名>/code-server/?folder=<路径>`）。

附加处理：

- 无参数时打开当前目录；支持 `~` 展开、中文和空格路径（URL 编码）。
- 传入文件时打开其所在目录（浏览器 URL 只能指定文件夹）。
- 路径不存在、code-server 未运行时给出中文错误提示并返回非 0。
- `code --url <路径>`：只打印地址不打开浏览器；`code -h`：帮助。
- 可用环境变量 `CODE_SERVER_PORT`、`CODE_CDP_PORT`、`CODE_SERVER_HOME` 覆盖默认端口与路径。

## 脚本源码（/usr/local/bin/code）

```bash
#!/usr/bin/env bash
# code — 用 VS Code (本机 code-server) 打开文件夹或文件
#
#   code [路径]        在 VS Code 中打开路径（默认当前目录）
#   code --url [路径]  只打印访问地址，不打开浏览器
#   code -h            显示帮助
#
# 行为：
#   1. 在 VS Code 集成终端内运行时，直接转交给 code-server 自带的远程 CLI，
#      支持 code 的全部原生参数（-r / -n / -g file:line / --diff 等）。
#   2. 其他场景（普通终端、Agent 等），在沙箱浏览器中新开标签页打开
#      http://127.0.0.1:${CODE_SERVER_PORT}/?folder=<路径>，并打印访问地址。

set -euo pipefail

CODE_SERVER_PORT="${CODE_SERVER_PORT:-8200}"
CDP_PORT="${CODE_CDP_PORT:-9222}"
CODE_SERVER_HOME="${CODE_SERVER_HOME:-/usr/local/code-server-4.104.0}"
REMOTE_CLI="$CODE_SERVER_HOME/lib/vscode/bin/remote-cli/code-linux.sh"

usage() {
  sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'
}

# 场景 1：VS Code 集成终端内，使用原生 CLI
if [[ -n "${VSCODE_IPC_HOOK_CLI:-}" && -x "$REMOTE_CLI" ]]; then
  exec "$REMOTE_CLI" "$@"
fi

print_only=0
target=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    --url) print_only=1; shift ;;
    --) shift; target="${1:-}"; break ;;
    -*) echo "code: 不支持的参数 '$1'（集成终端外仅支持 --url / -h）" >&2; exit 2 ;;
    *) target="$1"; shift ;;
  esac
done
target="${target:-.}"

# 展开 ~ 并转为绝对路径
target="${target/#\~/$HOME}"
if [[ ! -e "$target" ]]; then
  echo "code: 路径不存在: $target" >&2
  exit 1
fi
abs="$(realpath -- "$target")"

# 文件：打开其所在目录（浏览器 URL 只能指定文件夹）
folder="$abs"
if [[ ! -d "$abs" ]]; then
  folder="$(dirname -- "$abs")"
  echo "code: '$abs' 是文件，将打开其所在目录 $folder" >&2
fi

urlencode() {
  python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe="/"))' "$1"
}
query="folder=$(urlencode "$folder")"
local_url="http://127.0.0.1:${CODE_SERVER_PORT}/?${query}"

if ! curl -s -o /dev/null --max-time 3 "http://127.0.0.1:${CODE_SERVER_PORT}/healthz"; then
  echo "code: code-server 未在 127.0.0.1:${CODE_SERVER_PORT} 运行" >&2
  exit 1
fi

echo "本机地址:   $local_url"
echo "沙箱外访问: <沙箱域名>/code-server/?${query}"

[[ $print_only -eq 1 ]] && exit 0

# 场景 2：通过 DevTools 协议在沙箱浏览器中新开标签页
cdp_url="http://127.0.0.1:${CDP_PORT}/json/new?$(urlencode "$local_url")"
if resp="$(curl -s --max-time 5 -X PUT "$cdp_url")" && [[ "$resp" == *'"id"'* ]]; then
  tab_id="$(python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])' <<<"$resp")"
  curl -s --max-time 3 "http://127.0.0.1:${CDP_PORT}/json/activate/${tab_id}" >/dev/null || true
  echo "已在沙箱浏览器中用 VS Code 打开: $folder"
elif command -v xdg-open >/dev/null 2>&1 && [[ -n "${DISPLAY:-}" ]]; then
  xdg-open "$local_url" >/dev/null 2>&1 &
  echo "已通过 xdg-open 打开: $folder"
else
  echo "code: 未找到可用浏览器，请手动访问上面的地址" >&2
  exit 1
fi
```

## 验证结果

| 用例 | 结果 |
| --- | --- |
| `which code` / `bash -lc` / `sh -c` | 均解析到 `/usr/local/bin/code` |
| `code /home` | 退出码 0；浏览器新标签页 URL `http://127.0.0.1:8200/?folder=/home`，标题含 `home — code-server`，即已打开 `/home` |
| 无参数（在 `/home/gem` 下） | `folder=/home/gem` |
| `code --url /etc/hosts` | 提示是文件，打开所在目录 `/etc` |
| `code --url "/tmp/a b"`（不存在） | 提示路径不存在，退出码 1 |
| 中文 + 空格目录 | 正确编码为 `%E4%B8%AD%E6%96%87%20%E7%9B%AE%E5%BD%95` |
| 集成终端模式（设置 `VSCODE_IPC_HOOK_CLI`） | `code --version` 输出 `1.104.0`，`code -r /home` 退出码 0 |

## 使用方式

```bash
code /home            # 用 VS Code 打开 /home
code                  # 打开当前目录
code ~/opencode-workspace
code --url /home      # 只打印访问地址
```

## 回滚

```bash
sudo rm /usr/local/bin/code
```
