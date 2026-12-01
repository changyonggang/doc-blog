# doc 目录构建为 GitHub 博客（会话记录）

> 会话任务：把 `/home/gem/opencode-workspace/doc` 在 GitHub 上建成一个仓库，并构建为博客项目。

## 结果

| 项 | 内容 |
| --- | --- |
| 仓库 | [changyonggang/doc-blog](https://github.com/changyonggang/doc-blog)（公开） |
| 博客地址 | <https://changyonggang.github.io/doc-blog/> |
| 技术栈 | VitePress 1.6.4 + GitHub Actions + GitHub Pages |
| 本地仓库 | `/home/gem/opencode-workspace/doc` 本身就是 git 仓库，远端 `origin` 指向上面的仓库 |

## 实现要点

- **零配置收录**：`.vitepress/config.mts` 在构建时扫描根目录和各一级目录下的 `.md` / `.html`，自动生成侧边栏和首页文章列表。标题取正文第一个 `# 标题`（HTML 取 `<title>`），日期取文件名前缀，按日期倒序。
- **分类**：根目录 → 实践记录；`codex/`、`omp/`、`pi/`、`devvm/` 各一类。新增一级目录时在 `CATEGORIES` 里补一行。
- **HTML 图解**：VitePress 只处理 Markdown，所以在 `buildEnd` 钩子里把 `.html` 原路径拷进产物；侧边栏、首页和正文里指向 `.html` 的链接都加 `target="_blank"`，绕过 SPA 路由直接打开静态文件。
- **中文搜索**：本地搜索用 `Intl.Segmenter` 做中文分词，否则 MiniSearch 无法按词命中中文。
- **base 路径**：Actions 里根据 `GITHUB_REPOSITORY` 自动设为 `/doc-blog/`，本地默认 `/`，也可用 `BLOG_BASE` 覆盖。
- **依赖源**：仓库内 `.npmrc` 指向公共 npm 源，保证 `package-lock.json` 在 GitHub Actions 上可安装。

## 公开前脱敏

仓库公开前，把内网 IP、内部集群域名、内部 GitLab 链接与项目 ID、内部 npm 源、内部镜像仓库、内部域名后缀、公司邮箱、团队命名空间和内部存储类名替换为 `<内网IP-A>`、`<内部集群域名>` 这类占位符。脱敏前的原文打包备份在 `/home/gem/opencode-workspace/doc-backup-before-redact-20261201.tar.gz`（不在仓库内）。

## 日常使用

```bash
cd /home/gem/opencode-workspace/doc
npm run dev                     # 本地预览
git add -A && git commit -m "docs: 新增 xxx" && git push   # 推送后约 1 分钟自动发布
```

新写的文档以后仍放在这个目录，推送到 `main` 即可上线；如果文档包含内部信息，推送前要先脱敏。
