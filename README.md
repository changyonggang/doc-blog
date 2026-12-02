# 技术笔记

AI Coding Agent 源码解读（Codex / oh-my-pi / pi）与日常开发实践记录，使用 [VitePress](https://vitepress.dev/) 构建为博客，推送到 `main` 后由 GitHub Actions 自动发布到 GitHub Pages。

## 目录约定

目录结构完全自适应：**新增任意层级的文件夹或文件都不需要改配置**，侧边栏、导航、首页文章列表都会在构建时按真实目录自动生成。

| 目录 | 分类 |
| --- | --- |
| 根目录 | 实践记录 |
| `codex/` | Codex 源码解读 |
| `omp/` | oh-my-pi（omp）解读 |
| `pi/` | pi 源码解读 |
| `devvm/` | devvm 隔离沙箱 |
| `tools/` | 工具使用 |

- **文件夹**：一级目录是一个分类，多级子目录在侧边栏里显示为可展开的子分组。未登记的一级目录自动以目录名作为分类并排在末尾；想改分类名或排序，再往 `.vitepress/config.mts` 的 `CATEGORIES` 里补一条即可。
- **文件**：文件名格式 `yyyy-mm-dd-中文题目.md`，日期用于排序，正文第一个 `# 标题` 作为文章标题。复杂图表用 `.html` 保存，构建时原样拷贝，在侧边栏和首页以「图解」标记、新标签页打开。其他扩展名（`.json`、`.py` 等）不当作文章，只在文件夹索引页里列出。
- **文件夹索引页**：每个文件夹都会自动生成一个 `index.md`，汇总该目录下的子文件夹、文档和其他文件，侧边栏里点击分组标题即可进入。生成的页面带 `<!-- auto-folder-index -->` 标记，每次构建会重新生成；想自己写这个页面，删掉该标记即可，之后不会再被覆盖。
- **首页分类卡片**：手写在 `index.md` 的 `features` 里（用 `dir` 字段对应目录），新出现的目录会自动补一张卡片到末尾，不需要改 `index.md`。
- 新增文件夹/文件后，本地 `npm run dev` 是启动时扫描的，**需要重启 dev server**（`npm run build` 不受影响）才会看到新增内容。

## 移动端

站点整体做了小屏适配：侧边栏收进抽屉菜单，首页文章列表改为「日期一行、标题一行」，分类标签横向滑动，正文里的宽表格和宽图解在小屏下横向滚动而不撑破页面。

## 本地开发

```bash
npm install
npm run dev      # 本地预览 http://localhost:5173
npm run build    # 产物在 .vitepress/dist
npm run preview
```

本地构建默认 `base` 为 `/`；在 GitHub Actions 中自动取仓库名作为 `base`，也可用环境变量 `BLOG_BASE` 覆盖。
