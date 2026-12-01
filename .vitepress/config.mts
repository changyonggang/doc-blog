import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type DefaultTheme } from 'vitepress'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// 一级目录 → 分类名；根目录下的文档归入「实践记录」
const CATEGORIES: Record<string, string> = {
  '': '实践记录',
  codex: 'Codex 源码解读',
  omp: 'oh-my-pi（omp）解读',
  pi: 'pi 源码解读',
  devvm: 'devvm 隔离沙箱',
  tools: '工具使用'
}
const IGNORE_DIRS = new Set(['node_modules', '.vitepress', '.github', '.git', 'public'])
const IGNORE_FILES = new Set(['index.md', 'README.md'])

export interface Post {
  title: string
  date: string
  category: string
  dir: string
  link: string
  type: 'md' | 'html'
}

function readTitle(file: string, type: Post['type']): string | undefined {
  const text = fs.readFileSync(file, 'utf8')
  const m = type === 'md' ? text.match(/^#\s+(.+)$/m) : text.match(/<title>([^<]+)<\/title>/i)
  return m?.[1].trim()
}

function collectPosts(): Post[] {
  const posts: Post[] = []
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || IGNORE_DIRS.has(entry.name)) continue
      const abs = path.join(dir, entry.name)
      const rel = path.relative(ROOT, abs).split(path.sep).join('/')
      if (entry.isDirectory()) {
        walk(abs)
        continue
      }
      const ext = path.extname(entry.name)
      if ((ext !== '.md' && ext !== '.html') || IGNORE_FILES.has(rel)) continue
      const type = ext === '.md' ? 'md' : 'html'
      const base = entry.name.slice(0, -ext.length)
      const date = base.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? ''
      const fallback = base.replace(/^\d{4}-\d{2}-\d{2}-?/, '')
      const topDir = rel.includes('/') ? rel.split('/')[0] : ''
      posts.push({
        title: readTitle(abs, type) ?? fallback,
        date,
        category: CATEGORIES[topDir] ?? topDir,
        dir: topDir,
        link: '/' + (type === 'md' ? rel.replace(/\.md$/, '') : rel),
        type
      })
    }
  }
  walk(ROOT)
  return posts.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'zh'))
}

const posts = collectPosts()

function buildSidebar(): DefaultTheme.SidebarItem[] {
  const groups = new Map<string, Post[]>()
  for (const p of posts) {
    if (!groups.has(p.category)) groups.set(p.category, [])
    groups.get(p.category)!.push(p)
  }
  const order = Object.values(CATEGORIES)
  return [...groups.entries()]
    .sort(([a], [b]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
    .map(([category, items]) => ({
      text: `${category}（${items.length}）`,
      collapsed: true,
      items: items.map((p) => ({
        text: `${p.type === 'html' ? '📊 ' : ''}${p.date ? p.date.slice(5) + ' ' : ''}${p.title}`,
        link: p.link,
        ...(p.type === 'html' ? { target: '_blank', rel: 'noopener' } : {})
      }))
    }))
}

// 中文分词，让本地搜索能命中中文词语
const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' })
const tokenize = (text: string) =>
  [...segmenter.segment(text)].filter((s) => s.isWordLike).map((s) => s.segment)

const repo = process.env.GITHUB_REPOSITORY?.split('/')[1]
const base = process.env.BLOG_BASE ?? (repo ? `/${repo}/` : '/')

export default defineConfig({
  lang: 'zh-CN',
  title: '技术笔记',
  description: 'AI Coding Agent 源码解读与开发实践记录',
  base,
  lastUpdated: true,
  srcExclude: ['README.md', 'node_modules/**'],
  // HTML 图解在构建结束后原样拷贝，不作为页面参与死链检查
  ignoreDeadLinks: [/\.html$/],
  markdown: {
    lineNumbers: true,
    config(md) {
      // 指向 .html 图解的站内链接绕过 SPA 路由，直接在新标签页打开静态文件
      const render = md.renderer.rules.link_open!
      md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
        const href = tokens[idx].attrGet('href') ?? ''
        if (!/^[a-z]+:/i.test(href) && /\.html(#.*)?$/.test(href)) {
          tokens[idx].attrSet('target', '_blank')
          tokens[idx].attrSet('rel', 'noopener')
        }
        return render(tokens, idx, options, env, self)
      }
    }
  },
  themeConfig: {
    posts,
    categories: Object.values(CATEGORIES),
    nav: [
      { text: '首页', link: '/' },
      ...Object.entries(CATEGORIES).map(([dir, text]) => {
        const first = posts.find((p) => p.dir === dir && p.type === 'md')
        return { text, link: first?.link ?? '/' }
      })
    ],
    sidebar: buildSidebar(),
    outline: { level: [2, 3], label: '本页目录' },
    search: {
      provider: 'local',
      options: {
        miniSearch: { options: { tokenize }, searchOptions: { tokenize } },
        translations: {
          button: { buttonText: '搜索', buttonAriaLabel: '搜索' },
          modal: {
            noResultsText: '没有找到结果',
            resetButtonTitle: '清除',
            footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' }
          }
        }
      }
    },
    docFooter: { prev: '上一篇', next: '下一篇' },
    lastUpdated: { text: '最后更新' },
    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '目录',
    darkModeSwitchLabel: '主题',
    footer: { message: '由 VitePress 构建' }
  },
  buildEnd(siteConfig) {
    // VitePress 只处理 .md，把 HTML 图解按原路径拷贝到产物目录
    for (const p of posts.filter((p) => p.type === 'html')) {
      const rel = p.link.slice(1)
      const dest = path.join(siteConfig.outDir, rel)
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      fs.copyFileSync(path.join(ROOT, rel), dest)
    }
  }
})
