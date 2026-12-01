# 技术笔记

AI Coding Agent 源码解读（Codex / oh-my-pi / pi）与日常开发实践记录，使用 [VitePress](https://vitepress.dev/) 构建为博客，推送到 `main` 后由 GitHub Actions 自动发布到 GitHub Pages。

## 目录约定

| 目录 | 分类 |
| --- | --- |
| 根目录 | 实践记录 |
| `codex/` | Codex 源码解读 |
| `omp/` | oh-my-pi（omp）解读 |
| `pi/` | pi 源码解读 |
| `devvm/` | devvm 隔离沙箱 |

- 文件名格式：`yyyy-mm-dd-中文题目.md`，日期用于排序，正文第一个 `# 标题` 作为文章标题。
- 复杂图表用 `.html` 保存，构建时原样拷贝，在侧边栏和首页以「图解」标记、新标签页打开。
- 新增文档后无需改配置：侧边栏、首页文章列表都在构建时自动扫描生成。新增一级目录时，在 `.vitepress/config.mts` 的 `CATEGORIES` 里补一个分类名即可。

## 本地开发

```bash
npm install
npm run dev      # 本地预览 http://localhost:5173
npm run build    # 产物在 .vitepress/dist
npm run preview
```

本地构建默认 `base` 为 `/`；在 GitHub Actions 中自动取仓库名作为 `base`，也可用环境变量 `BLOG_BASE` 覆盖。
