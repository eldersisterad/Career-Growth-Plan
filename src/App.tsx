import { useState, useEffect, useMemo } from 'react'
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import './App.css'
import {
  generateRecommendations,
  streamRecommendations,
  streamTasks,
  streamSkills,
  streamSkillDetail,
  streamPlan,
  type Recommendation,
} from './services/llm'

function Home() {
  const savedRaw =
    typeof window !== 'undefined' ? sessionStorage.getItem('homeForm') : null
  let savedObj: { major?: string; region?: string; tier?: string } | null = null
  try {
    savedObj = savedRaw ? JSON.parse(savedRaw) : null
  } catch {
    savedObj = null
  }
  const [major, setMajor] = useState(savedObj?.major || '供应链管理')
  const [region, setRegion] = useState(savedObj?.region || '')
  const [tier, setTier] = useState(savedObj?.tier || '')
  const canNext = major.trim().length > 0
  const navigate = useNavigate()

  useEffect(() => {
    sessionStorage.setItem('homeForm', JSON.stringify({ major, region, tier }))
  }, [major, region, tier])

  return (
    <div className="page">
      <div className="card role-card">
        <div className="title">请输入你的专业方向</div>
        <input
          className="role-input"
          placeholder="供应链管理"
          value={major}
          onChange={(e) => setMajor(e.target.value)}
        />
        <div className="title" style={{ marginTop: 12 }}>请输入所在地区</div>
        <input
          className="role-input"
          placeholder="上海市"
          value={region}
          onChange={(e) => setRegion(e.target.value)}
        />
        <div className="title" style={{ marginTop: 12 }}>请输入院校层次</div>
        <input
          className="role-input"
          placeholder="985院校/211院校/普通本科/专科"
          value={tier}
          onChange={(e) => setTier(e.target.value)}
        />
        <button
          className="next-btn"
          disabled={!canNext}
          onClick={() =>
            navigate(
              `/recommend?major=${encodeURIComponent(major.trim())}&region=${encodeURIComponent(
                region.trim(),
              )}&tier=${encodeURIComponent(tier.trim())}`,
            )
          }
        >
          下一步
        </button>
      </div>
    </div>
  )
}

function Recommend() {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const major = params.get('major') || ''
  const region = params.get('region') || ''
  const tier = params.get('tier') || ''
  const recKey = `rec:${major}|${region}|${tier}`
  const recSavedRaw =
    typeof window !== 'undefined' ? sessionStorage.getItem(recKey) : null
  let recSaved: { items?: Recommendation[]; selected?: string | null } | null =
    null
  try {
    recSaved = recSavedRaw ? JSON.parse(recSavedRaw) : null
  } catch {
    recSaved = null
  }
  const [items, setItems] = useState<Recommendation[]>(recSaved?.items || [])
  const [error, setError] = useState<string | null>(null)
  const [streaming, setStreaming] = useState(false)
  const [streamText, setStreamText] = useState('')
  const [selected, setSelected] = useState<string | null>(recSaved?.selected || null)
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function regenerate() {
    setStreaming(true)
    setStreamText('')
    setError(null)
    setItems([])
    setSelected(null)
    let buf = ''
    await streamRecommendations(major, region, tier, (chunk) => {
      buf += chunk
      setStreamText((t) => t + chunk)
    })
    try {
      const jsonMatch =
        buf.match(/```json([\s\S]*?)```/i)?.[1] ??
        buf.match(/\[([\s\S]*?)\]/)?.[0] ??
        buf
      const arr = JSON.parse(jsonMatch) as Recommendation[]
      setItems(arr)
    } catch {
      const result = await generateRecommendations(major, region, tier)
      if (!('error' in result)) {
        setItems(result.items || [])
      } else {
        setError(result.error || '生成失败')
      }
    } finally {
      setStreaming(false)
    }
  }
  useEffect(() => {
    if (major && items.length === 0) {
      regenerate()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [major])
  useEffect(() => {
    sessionStorage.setItem(recKey, JSON.stringify({ items, selected }))
  }, [items, selected, recKey])

  const suggestions = useMemo(
    () => [
      '供应链规划师',
      '供应链数据分析师',
      '供应链库存分析师',
      '运营分析师',
      '产品运营专员',
      '物流协调专员',
      '数据产品经理',
      '算法工程师',
      '采购专员',
      '仓储主管',
    ],
    [],
  )
  const [manualQuery, setManualQuery] = useState('')
  const filtered = useMemo(() => {
    const q = manualQuery.trim().toLowerCase()
    if (!q) return []
    return suggestions.filter((s) => s.toLowerCase().includes(q)).slice(0, 6)
  }, [manualQuery, suggestions])
  function addManual(title: string) {
    setItems((prev) => [
      ...prev,
      { title, description: '用户手动添加的目标岗位' },
    ])
    setManualQuery('')
  }

  return (
    <div className="page">
      <div className="card recommend-card">
        <div className="recommend-title">
          你的专业方向为：{major || '未填写'}，所在地区：{region || '未填写'}，院校层次：{tier || '未填写'}
        </div>
        <div className="recommend-sub">
          根据您的地区、院校层次等信息，我们为您推荐以下目标岗位：
        </div>
        <div className="toolbar">
          <button className="regen-btn" onClick={regenerate} disabled={streaming}>
            {streaming ? '生成中...' : '重新生成'}
          </button>
          {error && <span className="error-text">{error}</span>}
        </div>
        {streaming && (
          <div className="stream-box">
            {streamText || '等待模型输出...'}
          </div>
        )}
        <div className="recommend-list">
          {items.map((it, idx) => (
            <div
              className={`rec-item ${
                selected === it.title ? 'selected' : ''
              }`}
              key={idx}
              onClick={() =>
                setSelected((prev) => (prev === it.title ? null : it.title))
              }
            >
              <div className="rec-title">{it.title}</div>
              <div className="rec-desc">{it.description}</div>
            </div>
          ))}
          <div className="rec-item add-item">
            <input
              className="manual-input"
              placeholder="手动添加目标岗位..."
              value={manualQuery}
              onChange={(e) => setManualQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && manualQuery.trim()) {
                  addManual(manualQuery.trim())
                  setSelected(manualQuery.trim())
                }
              }}
            />
            {filtered.length > 0 && (
              <div className="suggest-list">
                {filtered.map((s) => (
                  <div
                    className="suggest-item"
                    key={s}
                    onClick={() => {
                      addManual(s)
                      setSelected(s)
                    }}
                  >
                    {s}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="footer-actions">
          <button className="secondary" onClick={() => navigate(-1)}>
            返回
          </button>
          <button
            className="primary"
            disabled={!selected}
            onClick={() =>
              navigate(
                `/tasks?role=${encodeURIComponent(selected || '')}&major=${encodeURIComponent(
                  major,
                )}&region=${encodeURIComponent(region)}&tier=${encodeURIComponent(tier)}`,
              )
            }
          >
            下一步
          </button>
          <button
            className="outline"
            onClick={async () => {
              setBusy(true)
              let recBuf = ''
              await streamRecommendations(major, region, tier, (c: string) => {
                recBuf += c
              })
              let roleName = selected || ''
              try {
                const j =
                  recBuf.match(/```json([\s\S]*?)```/i)?.[1] ??
                  recBuf.match(/\[([\s\S]*?)\]/)?.[0] ??
                  recBuf
                const arr = JSON.parse(j) as Recommendation[]
                roleName = arr[0]?.title || roleName
              } catch {
                const res = await generateRecommendations(major, region, tier)
                if (!('error' in res)) roleName = res.items?.[0]?.title || roleName
              }
              if (!roleName) return
              let tasksBuf = ''
              await streamTasks(roleName, (c: string) => (tasksBuf += c))
              let tasksArr: string[] = []
              try {
                const jm =
                  tasksBuf.match(/```json([\s\S]*?)```/i)?.[1] ??
                  tasksBuf.match(/\[([\s\S]*?)\]/)?.[0] ??
                  tasksBuf
                const arr = JSON.parse(jm) as { title: string }[]
                tasksArr = arr.map((x) => x.title).slice(0, 3)
              } catch {
                tasksArr = ['任务A', '任务B', '任务C']
              }
              const detailsPayload: Record<
                string,
                Record<string, { knowledge: string[]; abilities: string[] }>
              > = {}
              for (const t of tasksArr) {
                let skillsBuf = ''
                await streamSkills(t, (c: string) => (skillsBuf += c))
                let skillsArr: string[] = []
                try {
                  const sm =
                    skillsBuf.match(/```json([\s\S]*?)```/i)?.[1] ??
                    skillsBuf.match(/\[([\s\S]*?)\]/)?.[0] ??
                    skillsBuf
                  const arr = JSON.parse(sm) as { title: string }[]
                  skillsArr = arr.map((x) => x.title).slice(0, 3)
                } catch {
                  skillsArr = ['技能A', '技能B', '技能C']
                }
                for (const s of skillsArr) {
                  let detBuf = ''
                  await streamSkillDetail(t, s, (c: string) => (detBuf += c))
                  try {
                    const dm =
                      detBuf.match(/```json([\s\S]*?)```/i)?.[1] ??
                      detBuf.match(/\{[\s\S]*\}/)?.[0] ??
                      detBuf
                    const obj = JSON.parse(dm) as {
                      knowledge?: string[]
                      abilities?: string[]
                    }
                    detailsPayload[t] = detailsPayload[t] || {}
                    detailsPayload[t][s] = {
                      knowledge: (obj.knowledge || []).slice(0, 3),
                      abilities: (obj.abilities || []).slice(0, 3),
                    }
                  } catch {
                    detailsPayload[t] = detailsPayload[t] || {}
                    detailsPayload[t][s] = {
                      knowledge: ['知识1', '知识2', '知识3'],
                      abilities: ['能力1', '能力2', '能力3'],
                    }
                  }
                }
              }
              navigate(
                `/plan?role=${encodeURIComponent(roleName)}&major=${encodeURIComponent(
                  major,
                )}&region=${encodeURIComponent(
                  region,
                )}&tier=${encodeURIComponent(
                  tier,
                )}&tasks=${encodeURIComponent(
                  JSON.stringify(tasksArr),
                )}&details=${encodeURIComponent(JSON.stringify(detailsPayload))}`,
              )
              setBusy(false)
            }}
          >
            直接生成全部
          </button>
        </div>
        {busy && (
          <div className="overlay">
            <div className="loader"></div>
            <div className="overlay-text">正在为你生成完整职业规划...</div>
          </div>
        )}
      </div>
    </div>
  )
}

type TaskItem = { title: string; description: string }
function Tasks() {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const role = params.get('role') || ''
  const region = params.get('region') || ''
  const major = params.get('major') || ''
  const tier = params.get('tier') || ''
  const tasksKey = `tasks:${role}|${major}|${region}|${tier}`
  const tasksSavedRaw =
    typeof window !== 'undefined' ? sessionStorage.getItem(tasksKey) : null
  let tasksSaved: { tasks?: TaskItem[]; selected?: string[] } | null = null
  try {
    tasksSaved = tasksSavedRaw ? JSON.parse(tasksSavedRaw) : null
  } catch {
    tasksSaved = null
  }
  const [tasks, setTasks] = useState<TaskItem[]>(tasksSaved?.tasks || [])
  const [streaming, setStreaming] = useState(false)
  const [streamText, setStreamText] = useState('')
  const [selected, setSelected] = useState<string[]>(tasksSaved?.selected || [])
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function regenerate() {
    setStreaming(true)
    setStreamText('')
    setError(null)
    setTasks([])
    let buf = ''
    await streamTasks(role, (chunk: string) => {
      buf += chunk
      setStreamText((t) => t + chunk)
    })
    try {
      const jsonMatch =
        buf.match(/```json([\s\S]*?)```/i)?.[1] ??
        buf.match(/\[([\s\S]*?)\]/)?.[0] ??
        buf
      const arr = JSON.parse(jsonMatch) as TaskItem[]
      setTasks(arr)
    } catch {
      // 回退静态示例
      setTasks([
        {
          title: '优化物流网络',
          description:
            '设计高效物流体系，降低运输成本并提升交付效率。',
        },
        {
          title: '制定供应链计划',
          description: '根据需求预测制定合理的供应链计划。',
        },
        {
          title: '协调供应商关系',
          description: '根据需求预测制定合理的供应链计划。',
        },
        {
          title: '预测需求与供应',
          description: '根据需求预测制定合理的供应链计划。',
        },
      ])
    } finally {
      setStreaming(false)
    }
  }

  useEffect(() => {
    if (role && tasks.length === 0) regenerate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role])
  useEffect(() => {
    sessionStorage.setItem(tasksKey, JSON.stringify({ tasks, selected }))
  }, [tasks, selected, tasksKey])

  function toggle(t: string) {
    setSelected((prev) => {
      if (prev.includes(t)) return prev.filter((x) => x !== t)
      if (prev.length >= 3) return prev // 限制最多3项
      return [...prev, t]
    })
  }

  const [manual, setManual] = useState('')
  const taskSuggestions = useMemo(
    () => [
      '优化物流网络',
      '制定供应链计划',
      '协调供应商关系',
      '预测需求与供应',
      '库存结构分析',
      '仓配路径优化',
    ],
    [],
  )
  const taskFiltered = useMemo(() => {
    const q = manual.trim().toLowerCase()
    if (!q) return []
    return taskSuggestions.filter((s) => s.toLowerCase().includes(q)).slice(0, 6)
  }, [manual, taskSuggestions])

  function addTask(title: string) {
    setTasks((prev) => [
      ...prev,
      { title, description: '用户手动添加的典型工作任务' },
    ])
    setManual('')
  }

  return (
    <div className="page">
      <div className="card recommend-card">
        <div className="recommend-title">目标岗位：{role || '未选择'}</div>
        <div className="recommend-sub">选择你最喜欢的工作任务</div>
        <div className="toolbar">
          <button
            className="regen-btn"
            onClick={regenerate}
            disabled={streaming}
          >
            {streaming ? '生成中...' : '重新生成'}
          </button>
          <button
            className="regen-btn"
            onClick={() => setSelected(tasks.slice(0, 3).map((t) => t.title))}
          >
            选择全部
          </button>
          {error && <span className="error-text">{error}</span>}
        </div>
        {streaming && <div className="stream-box">{streamText}</div>}
        <div className="recommend-list">
          {tasks.map((it, idx) => (
            <div
              className={`rec-item ${
                selected.includes(it.title) ? 'selected' : ''
              }`}
              key={idx}
              onClick={() => toggle(it.title)}
            >
              <div className="rec-title">{it.title}</div>
              <div className="rec-desc">{it.description}</div>
            </div>
          ))}
          <div className="rec-item add-item">
            <input
              className="manual-input"
              placeholder="手动添加典型工作任务..."
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && manual.trim()) {
                  addTask(manual.trim())
                  toggle(manual.trim())
                }
              }}
            />
            {taskFiltered.length > 0 && (
              <div className="suggest-list">
                {taskFiltered.map((s) => (
                  <div
                    className="suggest-item"
                    key={s}
                    onClick={() => {
                      addTask(s)
                      toggle(s)
                    }}
                  >
                    {s}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="footer-actions">
          <button className="secondary" onClick={() => navigate(-1)}>
            上一步
          </button>
          <button
            className="primary"
            disabled={selected.length === 0}
            onClick={() =>
              navigate(
                `/skills?role=${encodeURIComponent(role)}&tasks=${encodeURIComponent(
                  JSON.stringify(selected),
                )}&major=${encodeURIComponent(major)}&region=${encodeURIComponent(
                  region,
                )}&tier=${encodeURIComponent(tier)}`,
              )
            }
          >
            下一步
          </button>
          <button
            className="outline"
            onClick={async () => {
              setBusy(true)
              const qp = new URLSearchParams(location.search)
              const major = qp.get('major') || ''
              const region = qp.get('region') || ''
              const tasksArr = tasks.length ? tasks.map((x) => x.title).slice(0, 3) : []
              const detailsPayload: Record<
                string,
                Record<string, { knowledge: string[]; abilities: string[] }>
              > = {}
              for (const t of (tasksArr.length ? tasksArr : ['任务A', '任务B', '任务C'])) {
                let skillsBuf = ''
                await streamSkills(t, (c: string) => (skillsBuf += c))
                let skillsArr: string[] = []
                try {
                  const sm =
                    skillsBuf.match(/```json([\s\S]*?)```/i)?.[1] ??
                    skillsBuf.match(/\[([\s\S]*?)\]/)?.[0] ??
                    skillsBuf
                  const arr = JSON.parse(sm) as { title: string }[]
                  skillsArr = arr.map((x) => x.title).slice(0, 3)
                } catch {
                  skillsArr = ['技能A', '技能B', '技能C']
                }
                for (const s of skillsArr) {
                  let detBuf = ''
                  await streamSkillDetail(t, s, (c: string) => (detBuf += c))
                  try {
                    const dm =
                      detBuf.match(/```json([\s\S]*?)```/i)?.[1] ??
                      detBuf.match(/\{[\s\S]*\}/)?.[0] ??
                      detBuf
                    const obj = JSON.parse(dm) as {
                      knowledge?: string[]
                      abilities?: string[]
                    }
                    detailsPayload[t] = detailsPayload[t] || {}
                    detailsPayload[t][s] = {
                      knowledge: (obj.knowledge || []).slice(0, 3),
                      abilities: (obj.abilities || []).slice(0, 3),
                    }
                  } catch {
                    detailsPayload[t] = detailsPayload[t] || {}
                    detailsPayload[t][s] = {
                      knowledge: ['知识1', '知识2', '知识3'],
                      abilities: ['能力1', '能力2', '能力3'],
                    }
                  }
                }
              }
              navigate(
                `/plan?role=${encodeURIComponent(role)}&major=${encodeURIComponent(
                  major,
                )}&region=${encodeURIComponent(
                  region,
                )}&tier=${encodeURIComponent(
                  tier,
                )}&tasks=${encodeURIComponent(
                  JSON.stringify(tasksArr.length ? tasksArr : ['任务A', '任务B', '任务C']),
                )}&details=${encodeURIComponent(JSON.stringify(detailsPayload))}`,
              )
              setBusy(false)
            }}
          >
            直接生成全部
          </button>
        </div>
        {busy && (
          <div className="overlay">
            <div className="loader"></div>
            <div className="overlay-text">正在为你生成完整职业规划...</div>
          </div>
        )}
      </div>
    </div>
  )
}

type SkillItem = { title: string }
function Skills() {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const role = params.get('role') || ''
  const tasks = JSON.parse(params.get('tasks') || '[]') as string[]
  const major = params.get('major') || ''
  const region = params.get('region') || ''
  const tier = params.get('tier') || ''
  const skillsKey = `skills:${role}|${major}|${region}|${tier}`
  const skillsSavedRaw =
    typeof window !== 'undefined' ? sessionStorage.getItem(skillsKey) : null
  let skillsSaved:
    | {
        skillMap?: Record<string, SkillItem[]>
        selected?: Record<string, string[]>
        detailMap?: Record<string, Record<string, SkillDetail>>
        detailSelected?: Record<
          string,
          Record<string, { knowledge: string[]; abilities: string[] }>
        >
      }
    | null = null
  try {
    skillsSaved = skillsSavedRaw ? JSON.parse(skillsSavedRaw) : null
  } catch {
    skillsSaved = null
  }
  const [skillMap, setSkillMap] = useState<Record<string, SkillItem[]>>(
    skillsSaved?.skillMap || {},
  )
  const [streaming, setStreaming] = useState(false)
  const [selected, setSelected] = useState<Record<string, string[]>>(
    skillsSaved?.selected || {},
  )
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  function toggle(task: string, s: string) {
    setSelected((prev) => {
      const list = prev[task] || []
      if (list.includes(s)) {
        return { ...prev, [task]: list.filter((x) => x !== s) }
      }
      if (list.length >= 3) return prev
      return { ...prev, [task]: [...list, s] }
    })
  }

  type SkillDetail = {
    title: string
    description: string
    knowledge: string[]
    abilities: string[]
  }
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [detailMap, setDetailMap] = useState<
    Record<string, Record<string, SkillDetail>>
  >(skillsSaved?.detailMap || {})
  const [detailSelected, setDetailSelected] = useState<
    Record<string, Record<string, { knowledge: string[]; abilities: string[] }>>
  >(skillsSaved?.detailSelected || {})

  async function regenerate() {
    setStreaming(true)
    setError(null)
    setSkillMap({})
    setSelected({})
    for (const t of tasks) {
      let buf = ''
      await streamSkills(t, (chunk: string) => {
        buf += chunk
      })
      try {
        const txt = buf || ''
        const jsonMatch =
          txt.match(/```json([\s\S]*?)```/i)?.[1] ??
          txt.match(/\[([\s\S]*?)\]/)?.[0] ??
          txt
        const arr = JSON.parse(jsonMatch) as SkillItem[]
        setSkillMap((m) => ({ ...m, [t]: arr }))
      } catch {
        const fallback = [
          { title: '物流网络规划' },
          { title: '供应链网络弹性设计' },
          { title: '供应链数字化建模' },
        ]
        setSkillMap((m) => ({ ...m, [t]: fallback }))
      }
    }
    setStreaming(false)
  }

  useEffect(() => {
    if (tasks.length > 0 && Object.keys(skillMap).length === 0) regenerate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, params.get('tasks')])
  useEffect(() => {
    sessionStorage.setItem(
      skillsKey,
      JSON.stringify({ skillMap, selected, detailMap, detailSelected }),
    )
  }, [skillMap, selected, detailMap, detailSelected, skillsKey])

  const [manual, setManual] = useState<Record<string, string>>({})
  const skillSuggestions = useMemo(
    () => [
      '物流网络规划',
      '供应链弹性设计',
      '供应链数字化建模',
      '需求预测建模',
      '库存控制策略',
      '运输路径优化',
    ],
    [],
  )
  function addSkill(task: string, s: string) {
    setSkillMap((m) => {
      const list = m[task] || []
      return { ...m, [task]: [...list, { title: s }] }
    })
    toggle(task, s)
    setManual((v) => ({ ...v, [task]: '' }))
  }

  async function loadDetails(t: string) {
    setStreaming(true)
    for (const s of (selected[t] || []).slice(0, 3)) {
      let buf = ''
      await streamSkillDetail(t, s, (chunk: string) => {
        buf += chunk
      })
      try {
        const jsonMatch =
          buf.match(/```json([\s\S]*?)```/i)?.[1] ??
          buf.match(/\{[\s\S]*\}/)?.[0] ??
          buf
        const obj = JSON.parse(jsonMatch) as SkillDetail
        setDetailMap((dm) => ({
          ...dm,
          [t]: { ...(dm[t] || {}), [s]: obj },
        }))
      } catch {
        const obj: SkillDetail = {
          title: s,
          description:
            '围绕该技能在典型任务中的应用场景，涵盖流程方法与工具使用。',
          knowledge: ['供应链网络设计', '数字化技术', '数据分析与可视化'],
          abilities: ['技术应用能力', '系统思维能力', '风险评估与管理能力'],
        }
        setDetailMap((dm) => ({
          ...dm,
          [t]: { ...(dm[t] || {}), [s]: obj },
        }))
      }
    }
    setStreaming(false)
  }

  return (
    <div className="page">
      <div className="card recommend-card">
        <div className="recommend-title">目标岗位：{role || '未选择'}</div>
        <div className="recommend-sub">
          至少为每个典型工作任务选择一个你擅长的技能，每个典型工作任务最多选择3个技能
        </div>
        <div className="toolbar">
          <button className="regen-btn" onClick={regenerate} disabled={streaming}>
            {streaming ? '生成中...' : '重新生成'}
          </button>
          <button
            className="regen-btn"
            onClick={() =>
              tasks.forEach((t) =>
                setSelected((prev) => ({
                  ...prev,
                  [t]: (skillMap[t] || []).slice(0, 3).map((x) => x.title),
                })),
              )
            }
          >
            选择前三个
          </button>
          {error && <span className="error-text">{error}</span>}
        </div>
        {streaming && (
          <div className="stream-box">
            正在生成技能建议...
          </div>
        )}
        <div className="recommend-list">
          {tasks.map((t) => (
            <div className="rec-item" key={t}>
              <div className="rec-title">
                {t}
                <span
                  className="view-list"
                  onClick={async () => {
                    const now = !(expanded[t] || false)
                    setExpanded((e) => ({ ...e, [t]: now }))
                    if (now) await loadDetails(t)
                  }}
                >
                  查看清单
                </span>
              </div>
              <div className="rec-desc">
                {(skillMap[t] || []).map((s) => (
                  <span
                    className={`chip ${selected[t]?.includes(s.title) ? 'chip-selected' : ''}`}
                    key={s.title}
                    onClick={() => toggle(t, s.title)}
                  >
                    {s.title}
                  </span>
                ))}
              </div>
              {expanded[t] && (selected[t]?.length || 0) > 0 && (
                <div className="panel-wrap">
                  {(selected[t] || []).slice(0, 3).map((s) => {
                    const d = detailMap[t]?.[s]
                    return (
                      <div className="skill-panel" key={s}>
                        <div className="panel-header">{s}</div>
                        <div className="panel-desc">
                          {d?.description ||
                            '正在生成技能描述...'}
                        </div>
                        <div className="panel-section">
                          <div className="panel-section-title">知识清单</div>
                          <div>
                            {(d?.knowledge || ['生成中']).map((x, i) => {
                              const sel = detailSelected[t]?.[s]?.knowledge || []
                              const active = sel.includes(x)
                              return (
                                <span
                                  className={`chip ${active ? 'chip-selected' : ''}`}
                                  key={`${s}-k-${i}`}
                                  onClick={() =>
                                    setDetailSelected((prev) => {
                                      const curr = prev[t]?.[s]?.knowledge || []
                                      let next = curr
                                      if (active) {
                                        next = curr.filter((v) => v !== x)
                                      } else {
                                        if (curr.length >= 3) return prev
                                        next = [...curr, x]
                                      }
                                      return {
                                        ...prev,
                                        [t]: {
                                          ...(prev[t] || {}),
                                          [s]: {
                                            knowledge: next,
                                            abilities: prev[t]?.[s]?.abilities || [],
                                          },
                                        },
                                      }
                                    })
                                  }
                                >
                                  {x}
                                </span>
                              )
                            })}
                          </div>
                        </div>
                        <div className="panel-section">
                          <div className="panel-section-title">能力清单</div>
                          <div>
                            {(d?.abilities || ['生成中']).map((x, i) => {
                              const sel = detailSelected[t]?.[s]?.abilities || []
                              const active = sel.includes(x)
                              return (
                                <span
                                  className={`chip ${active ? 'chip-selected' : ''}`}
                                  key={`${s}-a-${i}`}
                                  onClick={() =>
                                    setDetailSelected((prev) => {
                                      const curr = prev[t]?.[s]?.abilities || []
                                      let next = curr
                                      if (active) {
                                        next = curr.filter((v) => v !== x)
                                      } else {
                                        if (curr.length >= 3) return prev
                                        next = [...curr, x]
                                      }
                                      return {
                                        ...prev,
                                        [t]: {
                                          ...(prev[t] || {}),
                                          [s]: {
                                            knowledge: prev[t]?.[s]?.knowledge || [],
                                            abilities: next,
                                          },
                                        },
                                      }
                                    })
                                  }
                                >
                                  {x}
                                </span>
                              )
                            })}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
              <div className="rec-desc" style={{ marginTop: 8 }}>
                <input
                  className="manual-input"
                  placeholder="手动选择技能点..."
                  value={manual[t] || ''}
                  onChange={(e) =>
                    setManual((v) => ({ ...v, [t]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    const q = (manual[t] || '').trim()
                    if (e.key === 'Enter' && q) addSkill(t, q)
                  }}
                />
                {Boolean((manual[t] || '').trim()) && (
                  <div className="suggest-list">
                    {skillSuggestions
                      .filter((s) =>
                        s
                          .toLowerCase()
                          .includes((manual[t] || '').trim().toLowerCase()),
                      )
                      .slice(0, 6)
                      .map((s) => (
                        <div
                          className="suggest-item"
                          key={s}
                          onClick={() => addSkill(t, s)}
                        >
                          {s}
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="footer-actions">
          <button className="secondary" onClick={() => navigate(-1)}>
            上一步
          </button>
          <button
            className="primary"
            disabled={
              !tasks.every((t) => (selected[t]?.length || 0) >= 1)
            }
            onClick={() => {
              const selectedTasks = tasks.filter(
                (t) => (selected[t]?.length || 0) > 0,
              )
              const detailsPayload: Record<
                string,
                Record<string, { knowledge: string[]; abilities: string[] }>
              > = {}
              for (const t of selectedTasks) {
                const skills = (selected[t] || []).slice(0, 3)
                for (const s of skills) {
                  const d = detailMap[t]?.[s]
                  const chosen = detailSelected[t]?.[s]
                  const know =
                    chosen?.knowledge && chosen.knowledge.length > 0
                      ? chosen.knowledge.slice(0, 3)
                      : (d?.knowledge || []).slice(0, 3)
                  const ab =
                    chosen?.abilities && chosen.abilities.length > 0
                      ? chosen.abilities.slice(0, 3)
                      : (d?.abilities || []).slice(0, 3)
                  detailsPayload[t] = detailsPayload[t] || {}
                  detailsPayload[t][s] = { knowledge: know, abilities: ab }
                }
              }
              navigate(
                `/plan?role=${encodeURIComponent(role)}&major=${encodeURIComponent(
                  major,
                )}&region=${encodeURIComponent(
                  region,
                )}&tier=${encodeURIComponent(
                  tier,
                )}&tasks=${encodeURIComponent(
                  JSON.stringify(selectedTasks),
                )}&details=${encodeURIComponent(JSON.stringify(detailsPayload))}`,
              )
            }}
          >
            下一步
          </button>
          <button
            className="outline"
            onClick={async () => {
              setBusy(true)
              let tasksBuf = ''
              await streamTasks(role, (c: string) => (tasksBuf += c))
              let tasksArr: string[] = []
              try {
                const jm =
                  tasksBuf.match(/```json([\s\S]*?)```/i)?.[1] ??
                  tasksBuf.match(/\[([\s\S]*?)\]/)?.[0] ??
                  tasksBuf
                const arr = JSON.parse(jm) as { title: string }[]
                tasksArr = arr.map((x) => x.title).slice(0, 3)
              } catch {
                tasksArr = ['任务A', '任务B', '任务C']
              }
              const detailsPayload: Record<
                string,
                Record<string, { knowledge: string[]; abilities: string[] }>
              > = {}
              for (const t of tasksArr) {
                let skillsBuf = ''
                await streamSkills(t, (c: string) => (skillsBuf += c))
                let skillsArr: string[] = []
                try {
                  const sm =
                    skillsBuf.match(/```json([\s\S]*?)```/i)?.[1] ??
                    skillsBuf.match(/\[([\s\S]*?)\]/)?.[0] ??
                    skillsBuf
                  const arr = JSON.parse(sm) as { title: string }[]
                  skillsArr = arr.map((x) => x.title).slice(0, 3)
                } catch {
                  skillsArr = ['技能A', '技能B', '技能C']
                }
                for (const s of skillsArr) {
                  let detBuf = ''
                  await streamSkillDetail(t, s, (c: string) => (detBuf += c))
                  try {
                    const dm =
                      detBuf.match(/```json([\s\S]*?)```/i)?.[1] ??
                      detBuf.match(/\{[\s\S]*\}/)?.[0] ??
                      detBuf
                    const obj = JSON.parse(dm) as {
                      knowledge?: string[]
                      abilities?: string[]
                    }
                    detailsPayload[t] = detailsPayload[t] || {}
                    detailsPayload[t][s] = {
                      knowledge: (obj.knowledge || []).slice(0, 3),
                      abilities: (obj.abilities || []).slice(0, 3),
                    }
                  } catch {
                    detailsPayload[t] = detailsPayload[t] || {}
                    detailsPayload[t][s] = {
                      knowledge: ['知识1', '知识2', '知识3'],
                      abilities: ['能力1', '能力2', '能力3'],
                    }
                  }
                }
              }
              navigate(
                `/plan?role=${encodeURIComponent(role)}&major=${encodeURIComponent(
                  major,
                )}&region=${encodeURIComponent(
                  region,
                )}&tier=${encodeURIComponent(
                  tier,
                )}&tasks=${encodeURIComponent(
                  JSON.stringify(tasksArr),
                )}&details=${encodeURIComponent(JSON.stringify(detailsPayload))}`,
              )
              setBusy(false)
            }}
          >
            直接生成全部
          </button>
        </div>
        {busy && (
          <div className="overlay">
            <div className="loader"></div>
            <div className="overlay-text">正在为你生成完整职业规划...</div>
          </div>
        )}
      </div>
    </div>
  )
}
function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/recommend" element={<Recommend />} />
      <Route path="/tasks" element={<Tasks />} />
      <Route path="/skills" element={<Skills />} />
      <Route path="/plan" element={<Plan />} />
    </Routes>
  )
}

export default App

function Plan() {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const major = params.get('major') || ''
  const region = params.get('region') || ''
  const tier = params.get('tier') || ''
  const role = params.get('role') || ''
  const tasks = JSON.parse(params.get('tasks') || '[]') as string[]
  const initialDetails = JSON.parse(params.get('details') || '{}') as Record<
    string,
    Record<string, { knowledge: string[]; abilities: string[] }>
  >
  const [streaming, setStreaming] = useState(false)
  const [text, setText] = useState('')
  const [details, setDetails] = useState(initialDetails)
  const navigate = useNavigate()

  

  useEffect(() => {
    async function ensureDetails() {
      for (const t of tasks) {
        let skills = Object.keys(details[t] || {})
        if (skills.length === 0) {
          let buf = ''
          await streamSkills(t, (chunk: string) => {
            buf += chunk
          })
          try {
            const jsonMatch =
              buf.match(/```json([\s\S]*?)```/i)?.[1] ??
              buf.match(/\[([\s\S]*?)\]/)?.[0] ??
              buf
            const arr = JSON.parse(jsonMatch) as { title: string }[]
            const top = arr.map((x) => x.title).slice(0, 3)
            setDetails((d) => ({
              ...d,
              [t]: {
                ...(d[t] || {}),
                ...Object.fromEntries(
                  top.map((s) => [s, { knowledge: [], abilities: [] }]),
                ),
              },
            }))
            skills = top
          } catch {
            const fallback = ['技能A', '技能B', '技能C']
            setDetails((d) => ({
              ...d,
              [t]: {
                ...(d[t] || {}),
                ...Object.fromEntries(
                  fallback.map((s) => [s, { knowledge: [], abilities: [] }]),
                ),
              },
            }))
            skills = fallback
          }
        }
        for (const s of skills) {
          const entry = details[t][s] || { knowledge: [], abilities: [] }
          const need =
            (entry.knowledge?.length || 0) === 0 ||
            (entry.abilities?.length || 0) === 0
          if (!need) continue
          let buf = ''
          await streamSkillDetail(t, s, (chunk: string) => {
            buf += chunk
          })
          try {
            const jsonMatch =
              buf.match(/```json([\s\S]*?)```/i)?.[1] ??
              buf.match(/\{[\s\S]*\}/)?.[0] ??
              buf
            const obj = JSON.parse(jsonMatch) as {
              knowledge?: string[]
              abilities?: string[]
            }
            const k = (obj.knowledge || []).slice(0, 3)
            const a = (obj.abilities || []).slice(0, 3)
            setDetails((d) => ({
              ...d,
              [t]: {
                ...(d[t] || {}),
                [s]: {
                  knowledge: k.length ? k : entry.knowledge.slice(0, 3),
                  abilities: a.length ? a : entry.abilities.slice(0, 3),
                },
              },
            }))
          } catch {
            // keep existing entry or empty
          }
        }
      }
    }
    ensureDetails()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, tasks.join(','), JSON.stringify(initialDetails)])

  useEffect(() => {
    async function run() {
      setStreaming(true)
      setText('')
      await streamPlan(
        { major, region, tier, role, tasks, details },
        (chunk: string) => setText((t) => t + chunk),
      )
      setStreaming(false)
    }
    if (role) run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, major, region, params.get('tasks'), params.get('details')])

  return (
    <div className="page plan-page">
      <div className="plan-left">
        <div className="plan-group">
          <div className="plan-title">专业 / 地区</div>
          <div className="plan-chip">{major}</div>
          <div className="plan-chip">{region}</div>
          <div className="plan-chip">{tier}</div>
        </div>
        <div className="plan-group">
          <div className="plan-title">目标岗位</div>
          <div className="plan-chip highlight">{role}</div>
        </div>
        <div className="plan-group">
          <div className="plan-title">典型工作任务</div>
          {tasks.map((t) => (
            <div className="plan-item" key={t}>
              <div className="plan-subtitle">{t}</div>
              <div className="plan-sublist">
                {Object.keys(details[t] || {}).map((s) => (
                  <div className="plan-skill" key={`${t}-${s}`}>
                    <div className="plan-skill-title">{s}</div>
                    <div className="plan-skill-list plan-skill-list-row">
                      {(details[t][s].knowledge || []).map((k) => (
                        <span className="chip-green tag-knowledge" key={`${t}-${s}-k-${k}`}>
                          知 {k}
                        </span>
                      ))}
                      {(details[t][s].abilities || []).map((a) => (
                        <span className="chip-green tag-ability" key={`${t}-${s}-a-${a}`}>
                          能 {a}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="footer-actions">
          <button className="secondary" onClick={() => navigate(-1)}>
            上一步
          </button>
        </div>
      </div>
      <div className="plan-right">
        <div className="plan-card">
          <div className="plan-card-header">
            <div className="plan-card-title">职业成长规划</div>
            <span className="badge">草稿</span>
          </div>
          <div className="plan-text">
            {text || (streaming ? '生成中...' : '等待生成...')}
          </div>
          <div className="plan-footer">
            <div className="footer-left">
              <button
                className="ghost-btn"
                onClick={async () => {
                  setStreaming(true)
                  setText('')
                  await streamPlan(
                    { major, region, tier, role, tasks, details },
                    (chunk: string) => setText((t) => t + chunk),
                  )
                  setStreaming(false)
                }}
                disabled={streaming}
              >
                {streaming ? '生成中...' : '重新生成'}
              </button>
              <button
                className="icon-btn"
                onClick={() => navigator.clipboard.writeText(text || '')}
              >
                复制
              </button>
            </div>
            <button
              className="primary-btn"
              onClick={() =>
                navigate(
                  `/recommend?major=${encodeURIComponent(
                    major,
                  )}&region=${encodeURIComponent(region)}&tier=${encodeURIComponent(tier)}`,
                )
              }
            >
              探索岗位
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
