<script setup lang="ts">
import { computed, ref } from 'vue'
import { useData, withBase } from 'vitepress'

interface Post {
  title: string
  date: string
  category: string
  link: string
  type: 'md' | 'html'
}

const { theme } = useData()
const posts = computed<Post[]>(() => theme.value.posts ?? [])
const categories = computed(() => [
  '全部',
  ...new Set([...(theme.value.categories ?? []), ...posts.value.map((p) => p.category)])
])
const active = ref('全部')
const visible = computed(() =>
  active.value === '全部' ? posts.value : posts.value.filter((p) => p.category === active.value)
)
const count = (c: string) => (c === '全部' ? posts.value.length : posts.value.filter((p) => p.category === c).length)
</script>

<template>
  <div class="post-list">
    <div class="tabs">
      <button
        v-for="c in categories"
        :key="c"
        :class="{ active: c === active }"
        @click="active = c"
      >
        {{ c }} <span class="count">{{ count(c) }}</span>
      </button>
    </div>
    <ul>
      <li v-for="p in visible" :key="p.link">
        <span class="date">{{ p.date }}</span>
        <a
          :href="withBase(p.link)"
          :target="p.type === 'html' ? '_blank' : undefined"
          :rel="p.type === 'html' ? 'noopener' : undefined"
        >{{ p.title }}</a>
        <span v-if="p.type === 'html'" class="badge">图解</span>
        <span class="category">{{ p.category }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.post-list {
  max-width: 1152px;
  margin: 0 auto;
  padding: 32px 24px 64px;
}
.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;
}
.tabs button {
  padding: 4px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 16px;
  font-size: 14px;
  color: var(--vp-c-text-2);
  transition: all 0.2s;
}
.tabs button:hover,
.tabs button.active {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}
.count {
  font-size: 12px;
  opacity: 0.7;
}
ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
li {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px dashed var(--vp-c-divider);
}
.date {
  flex-shrink: 0;
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  color: var(--vp-c-text-3);
}
li a {
  min-width: 0;
  font-weight: 500;
  color: var(--vp-c-text-1);
}
li a:hover {
  color: var(--vp-c-brand-1);
}
.badge {
  flex-shrink: 0;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 12px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}
.category {
  margin-left: auto;
  flex-shrink: 0;
  font-size: 12px;
  color: var(--vp-c-text-3);
}
@media (max-width: 640px) {
  .post-list {
    padding: 20px 16px 48px;
  }
  /* 分类多时改为横向滚动，避免换行占掉大半屏 */
  .tabs {
    flex-wrap: nowrap;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    padding-bottom: 4px;
  }
  .tabs::-webkit-scrollbar {
    display: none;
  }
  .tabs button {
    flex-shrink: 0;
    white-space: nowrap;
  }
  /* 一行一条改为：日期一行、标题一行 */
  li {
    display: block;
    padding: 12px 0;
  }
  .date {
    display: block;
    margin-bottom: 2px;
  }
  li a {
    display: inline;
  }
  .badge {
    margin-left: 6px;
  }
  .category {
    display: none;
  }
}
</style>
