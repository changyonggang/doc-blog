import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type DefaultTheme } from 'vitepress'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// 一级目录 → 分类名；根目录下的文档归入「实践记录」。
// 未登记的目录会自动以目录名作为分类，新增文件夹无需改配置。
const CATEGORIES: Record<string, string> = {
  '': '实践记录',
  codex: 'Codex 源码解读',
  omp: 'oh-my-pi（omp）解读',
  pi: 'pi 源码解读',
  devvm: 'devvm 隔离沙箱',
  tools: '工具使用'
}
const IGNORE_DIRS = new Set(['node_modules', '.vitepress', '.github', '.git', 'public', 'dist'])
const IGNORE_FILE_BASENAMES = new Set(['README.md'])
// 每个文件夹的索引页统一叫 index.md，不计入文章列表
const INDEX_BASENAME = 'index.md'
// 带此标记的 index.md 视为自动生成，每次构建重新写入；删掉标记即视为手写页面，永不覆盖
const GENERATED_MARK = '<!-- auto-folder-index -->'

export interface Post {
  title: string
  date: string
  category: string
  dir: string
  link: string
  type: 'md' | 'html'
}

interface FileEntry {
  name: string
  rel: string
  size: number
  type: 'md' | 'html' | 'other'
  title: string
  date: string
  link: string
}

interface TreeNode {
  name: string
  rel: string
  title: string
  files: FileEntry[]
  others: FileEntry[]
  children: TreeNode[]
}

function readTitle(file: string, type: 'md' | 'html'): string | undefined {
  const text = fs.readFileSync(file, 'utf8')
  const m = type === 'md' ? text.match(/^#\s+(.+)$/m) : text.match(/<title>([^<]+)<\/title>/i)
  return m?.[1].trim()
}

function fileEntry(abs: string, rel: string): FileEntry {
  const name = path.basename(abs)
  const ext = path.extname(name)
  const type = ext === '.md' ? 'md' : ext === '.html' ? 'html' : 'other'
  const base = name.slice(0, -ext.length)
  return {
    name,
    rel,
    size: fs.statSync(abs).size,
    type,
    date: base.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? '',
    title: type === 'other' ? name : (readTitle(abs, type) ?? base.replace(/^\d{4}-\d{2}-\d{2}-?/, '')),
    link: '/' + (type === 'md' ? rel.replace(/\.md$/, '') : rel)
  }
}

// 目录树：新增任意层级的文件夹或文件都会自动进来
function buildTree(): TreeNode {
  const make = (name: string, rel: string): TreeNode => ({
    name,
    rel,
    title: CATEGORIES[rel] ?? name,
    files: [],
    others: [],
    children: []
  })
  const root = make('', '')
  const walk = (dir: string, node: TreeNode) => {
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => !e.name.startsWith('.') && !IGNORE_DIRS.has(e.name))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh'))
    for (const entry of entries) {
      const abs = path.join(dir, entry.name)
      const rel = path.relative(ROOT, abs).split(path.sep).join('/')
      if (entry.isDirectory()) {
        const child = make(entry.name, rel)
        node.children.push(child)
        walk(abs, child)
        continue
      }
      if (IGNORE_FILE_BASENAMES.has(entry.name) || entry.name === INDEX_BASENAME) continue
      const file = fileEntry(abs, rel)
      ;(file.type === 'other' ? node.others : node.files).push(file)
    }
  }
  walk(ROOT, root)
  return root
}

const tree = buildTree()

const byDate = (a: { date: string; title: string }, b: { date: string; title: string }) =>
  b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'zh')

// 未登记的目录排在已登记之后
const orderOf = (rel: string) => {
  const i = Object.keys(CATEGORIES).indexOf(rel)
  return i === -1 ? 99 : i
}
const byCategoryOrder = (a: { rel: string; title: string }, b: { rel: string; title: string }) =>
  (orderOf(a.rel) + 1 || 99) - (orderOf(b.rel) + 1 || 99) || a.title.localeCompare(b.title, 'zh')

const topLevel: TreeNode[] = [tree, ...tree.children].sort(byCategoryOrder)

function collectPosts(): Post[] {
  const posts: Post[] = []
  // 根目录文档归「实践记录」，子目录里的文档归各自的一级目录；两层不能互相递归，否则会重复
  const visit = (node: TreeNode, top: TreeNode) => {
    for (const f of node.files) {
      posts.push({ title: f.title, date: f.date, category: top.title, dir: top.rel, link: f.link, type: f.type as Post['type'] })
    }
    for (const child of node.children) visit(child, top)
  }
  for (const f of tree.files) {
    posts.push({ title: f.title, date: f.date, category: tree.title, dir: '', link: f.link, type: f.type as Post['type'] })
  }
  for (const top of tree.children) visit(top, top)
  return posts.sort(byDate)
}

const posts = collectPosts()

function docItem(p: FileEntry): DefaultTheme.SidebarItem {
  return {
    text: `${p.type === 'html' ? '📊 ' : ''}${p.date ? p.date.slice(5) + ' ' : ''}${p.title}`,
    link: p.link,
    ...(p.type === 'html' ? { target: '_blank', rel: 'noopener' } : {})
  }
}

function countFiles(node: TreeNode, key: 'files' | 'others'): number {
  return node[key].length + node.children.reduce((n, c) => n + countFiles(c, key), 0)
}

// 一个文件夹 → 一个可点击的侧边栏分组，子文件夹在前、文档在后
function sidebarGroup(node: TreeNode): DefaultTheme.SidebarItem | null {
  const items = [
    ...node.children.map(sidebarGroup).filter((g): g is DefaultTheme.SidebarItem => g !== null),
    ...[...node.files].sort(byDate).map(docItem)
  ]
  if (!items.length) return null
  return {
    text: `${node.title}（${countFiles(node, 'files')}）`,
    collapsed: true,
    link: `/${node.rel}/`,
    items
  }
}

function buildSidebar(): DefaultTheme.SidebarItem[] {
  return topLevel.map((node) => {
    if (node.rel !== '') return sidebarGroup(node)
    // 根目录文档单独一组，首页本身就是根目录入口，不再单独链接
    return {
      text: `${node.title}（${node.files.length}）`,
      collapsed: true,
      items: [...node.files].sort(byDate).map(docItem)
    } satisfies DefaultTheme.SidebarItem
  }).filter((g): g is DefaultTheme.SidebarItem => g !== null)
}

// ---------- 文件夹索引页 ----------

function formatSize(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

function indexPage(node: TreeNode): string {
  const dirs = [...node.children].sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  const docs = [...node.files].sort(byDate)
  const others = [...node.others].sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  const segs = node.rel.split('/')
  const crumbs = ['[首页](/)']
  segs.forEach((seg, i) => {
    const target = '/' + segs.slice(0, i + 1).join('/') + '/'
    const label = CATEGORIES[segs.slice(0, i + 1).join('/')] ?? seg
    crumbs.push(i === segs.length - 1 ? `**${label}**` : `[${label}](${target})`)
  })

  const out = [GENERATED_MARK, '', `# ${node.title}`, '', `${crumbs.join(' / ')}`, '']
  out.push(`> \`${node.rel}/\` 目录下的文件夹与文件一览，构建时自动生成，无需手工维护。`, '')

  if (dirs.length) {
    out.push('## 📁 子文件夹', '')
    for (const d of dirs) {
      const docs = countFiles(d, 'files')
      const others = countFiles(d, 'others')
      const stat = [docs ? `${docs} 篇文档` : '', others ? `${others} 个其他文件` : ''].filter(Boolean).join(' · ')
      out.push(`- [${d.name}](./${d.name}/)${stat ? ` — ${stat}` : ''}`)
    }
    out.push('')
  }
  if (docs.length) {
    out.push('## 📄 文档', '')
    for (const p of docs) {
      const icon = p.type === 'html' ? '📊 ' : ''
      const date = p.date ? `\`${p.date}\` ` : ''
      out.push(`- ${icon}${date}[${p.title}](./${p.name})`)
    }
    out.push('')
  }
  if (others.length) {
    out.push('## 📎 其他文件', '')
    for (const f of others) out.push(`- \`${f.name}\` — ${formatSize(f.size)}`)
    out.push('')
  }
  return out.join('\n')
}

function writeIndexPages(node: TreeNode) {
  for (const child of node.children) {
    if (child.files.length || child.others.length || child.children.length) {
      const dest = path.join(ROOT, child.rel, INDEX_BASENAME)
      // 手写的 index.md（不含自动生成标记）原样保留
      if (!fs.existsSync(dest) || fs.readFileSync(dest, 'utf8').includes(GENERATED_MARK)) {
        fs.writeFileSync(dest, indexPage(child))
      }
    }
    writeIndexPages(child)
  }
}
writeIndexPages(tree)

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
    categories: topLevel.map((n) => n.title),
    nav: [
      { text: '首页', link: '/' },
      ...topLevel.map((n) => ({ text: n.title, link: n.rel ? `/${n.rel}/` : '/' }))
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
  // 首页 feature 卡片手写在 index.md 里（用 dir 字段对应目录）；新出现的目录自动补在后面
  transformPageData(pageData) {
    if (pageData.relativePath !== 'index.md') return
    const cards = (pageData.frontmatter.features as { dir?: string }[] | undefined) ?? []
    const known = new Set(cards.map((c) => c.dir).filter((d): d is string => d !== undefined))
    const extra = topLevel
      .filter((n) => !known.has(n.rel))
      .map((n) => {
        const docs = countFiles(n, 'files')
        const others = countFiles(n, 'others')
        return {
          icon: '📁',
          title: n.title,
          details: `${docs} 篇文档${others ? `、${others} 个其他文件` : ''}，按目录自动归类。`
        }
      })
    if (extra.length) pageData.frontmatter.features = [...cards, ...extra]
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
