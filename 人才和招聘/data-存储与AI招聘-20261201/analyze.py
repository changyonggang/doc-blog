#!/usr/bin/env python3
"""分析 /tmp/boss_data 下的 boss-cli 搜索结果 JSON。"""
import json, glob, re, statistics
from collections import Counter, defaultdict

jobs = {}  # encryptJobId -> job dict + sources
for f in sorted(glob.glob('/tmp/boss_data/*.json')):
    if f.endswith('run.sh') or 'summary' in f:
        continue
    try:
        d = json.load(open(f))
    except Exception:
        continue
    if not d.get('ok'):
        continue
    for j in d['data'].get('jobList', []):
        jid = j.get('encryptJobId')
        if not jid:
            continue
        src = f.split('/')[-1].split('.')[0]
        if jid in jobs:
            jobs[jid]['_srcs'].add(src)
        else:
            j = dict(j)
            j['_srcs'] = {src}
            jobs[jid] = j

def direction(j):
    s = ' '.join(j['_srcs'])
    st = any(x.startswith('s_') for x in j['_srcs'])
    ai = any(x.startswith('a_') for x in j['_srcs'])
    return 'both' if st and ai else ('storage' if st else 'ai')

def parse_salary(desc):
    """'50-75K·15薪' -> (50, 75); '100-200K/天' 等异常返回 None"""
    m = re.match(r'(\d+)-(\d+)K', desc or '')
    if m:
        return int(m.group(1)), int(m.group(2))
    m = re.match(r'(\d+)K', desc or '')
    if m:
        return int(m.group(1)), int(m.group(1))
    return None

def annual_mult(desc):
    m = re.search(r'·(\d+)薪', desc or '')
    return int(m.group(1)) if m else 12

allj = list(jobs.values())
print(f'去重后总岗位数: {len(allj)}')
for d in ('storage', 'ai', 'both'):
    print(f'  {d}: {sum(1 for j in allj if direction(j)==d)}')

stats = {}
for d in ('storage', 'ai'):
    sub = [j for j in allj if direction(j) == d]
    sal = [(parse_salary(j.get("salaryDesc",""))[0], parse_salary(j.get("salaryDesc",""))[1]) for j in sub if parse_salary(j.get("salaryDesc",""))]
    lows = [x[0] for x in sal]; highs = [x[1] for x in sal]
    mids = [(x[0]+x[1])/2 for x in sal]
    stats[d] = {
        'n': len(sub),
        'sal_n': len(sal),
        'low_med': statistics.median(lows), 'high_med': statistics.median(highs),
        'mid_mean': round(statistics.mean(mids), 1), 'mid_med': statistics.median(mids),
        'low_min': min(lows), 'high_max': max(highs),
    }
    print(f'\n== {d} 薪资 (K/月) ==')
    print(f"  样本 {len(sal)}  下限中位 {stats[d]['low_med']}  上限中位 {stats[d]['high_med']}  中值均值 {stats[d]['mid_mean']}  区间 {min(lows)}-{max(highs)}")

# 城市维度
print('\n== 城市分布 ==')
for d in ('storage', 'ai'):
    sub = [j for j in allj if direction(j) == d]
    c = Counter(j.get('cityName', '?') for j in sub)
    print(f'  {d}:', dict(c.most_common(8)))

# 城市薪资中值
print('\n== 城市薪资中值(月K) ==')
for d in ('storage', 'ai'):
    sub = [j for j in allj if direction(j) == d]
    byc = defaultdict(list)
    for j in sub:
        p = parse_salary(j.get('salaryDesc',''))
        if p: byc[j.get('cityName','?')].append((p[0]+p[1])/2)
    row = {c: statistics.median(v) for c, v in sorted(byc.items()) if len(v) >= 3}
    print(f'  {d}:', {k: v for k, v in sorted(row.items(), key=lambda x: -x[1])})

# 技能
print('\n== 技能 TOP20 ==')
for d in ('storage', 'ai'):
    sub = [j for j in allj if direction(j) == d]
    sk = Counter()
    for j in sub:
        for s in j.get('skills', []):
            sk[s] += 1
    print(f'  {d}:', sk.most_common(20))

# 公司
print('\n== 公司 TOP15 ==')
for d in ('storage', 'ai'):
    sub = [j for j in allj if direction(j) == d]
    c = Counter(j.get('brandName', '?') for j in sub)
    print(f'  {d}:', c.most_common(15))

# 经验/学历
print('\n== 经验要求 ==')
for d in ('storage', 'ai'):
    sub = [j for j in allj if direction(j) == d]
    print(f'  {d}:', Counter(j.get('jobExperience','?') for j in sub).most_common())
print('\n== 学历要求 ==')
for d in ('storage', 'ai'):
    sub = [j for j in allj if direction(j) == d]
    print(f'  {d}:', Counter(j.get('jobDegree','?') for j in sub).most_common())

# 职级/角色
print('\n== 角色层级 ==')
def level(name):
    if re.search(r'总监|VP|负责人|首席', name): return '总监/负责人'
    if re.search(r'架构师|架构', name): return '架构师'
    if re.search(r'专家|资深|高级|Staff|Principal', name): return '专家/资深'
    if re.search(r'leader|Lead|经理|主管', name): return 'Lead/经理'
    return '工程师/其他'
for d in ('storage', 'ai'):
    sub = [j for j in allj if direction(j) == d]
    print(f'  {d}:', Counter(level(j.get('jobName','')) for j in sub).most_common())

# 交叉岗位
print('\n== 存储+AI 交叉岗位 ==')
both = [j for j in allj if direction(j) == 'both']
print(f'  出现在两类搜索结果的岗位: {len(both)}')
for j in both[:10]:
    print(f"  - {j.get('jobName')} | {j.get('salaryDesc')} | {j.get('brandName')} | {j.get('cityName')}")
cross_name = [j for j in allj if re.search(r'AI|智算|大模型|GPU|算力', j.get('jobName',''), re.I) and re.search(r'存储|存储', j.get('jobName',''))]
print(f'  职位名同时含 AI 与 存储: {len(cross_name)}')
for j in cross_name[:15]:
    print(f"  - {j.get('jobName')} | {j.get('salaryDesc')} | {j.get('brandName')} | {j.get('cityName')} | {','.join(j.get('skills',[]))}")

# 薪资分段
print('\n== 薪资分段(上限) ==')
def band(h):
    if h < 30: return '<30K'
    if h < 50: return '30-50K'
    if h < 75: return '50-75K'
    if h < 100: return '75-100K'
    return '100K+'
for d in ('storage', 'ai'):
    sub = [j for j in allj if direction(j) == d]
    c = Counter()
    for j in sub:
        p = parse_salary(j.get('salaryDesc',''))
        if p: c[band(p[1])] += 1
    print(f'  {d}:', dict(c))

# 薪资 vs 层级
print('\n== 层级薪资中值 ==')
for d in ('storage', 'ai'):
    sub = [j for j in allj if direction(j) == d]
    byl = defaultdict(list)
    for j in sub:
        p = parse_salary(j.get('salaryDesc',''))
        if p: byl[level(j.get('jobName',''))].append((p[0]+p[1])/2)
    print(f'  {d}:', {k: statistics.median(v) for k, v in sorted(byl.items()) if v})

# 输出样例职位名
print('\n== 职位名样例(存储) ==')
for j in [j for j in allj if direction(j)=='storage'][:25]:
    print(f"  {j.get('jobName')} | {j.get('salaryDesc')} | {j.get('brandName')}")
print('\n== 职位名样例(AI) ==')
for j in [j for j in allj if direction(j)=='ai'][:25]:
    print(f"  {j.get('jobName')} | {j.get('salaryDesc')} | {j.get('brandName')}")

json.dump({k: v for k, v in stats.items()}, open('/tmp/boss_data/summary.json','w'), ensure_ascii=False, indent=1)
