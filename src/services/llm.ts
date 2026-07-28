export type Recommendation = { title: string; description: string }

const BASE_URL =
  (import.meta.env.VITE_DASHSCOPE_BASE_URL as string) ||
  'https://dashscope.aliyuncs.com/compatible-mode/v1'
const MODEL_NAME =
  (import.meta.env.VITE_DASHSCOPE_MODEL as string) ||
  'qwen3-next-80b-a3b-instruct'
const API_KEY =
  ((import.meta.env.VITE_DASHSCOPE_API_KEY as string) ||
    '') as string

function buildPrompt(major: string, region?: string, tier?: string) {
  return [
    {
      role: 'system',
      content:
        '你是一个职业推荐助手。综合用户的专业方向、所在地区与院校层次，推荐3个匹配度高的目标岗位，并给出简洁的岗位说明。',
    },
    {
      role: 'user',
      content:
        `用户的专业方向：${major}。\n所在地区：${region || '未填写'}。\n院校层次：${tier || '未填写'}。\n` +
        '请用JSON数组返回，元素格式：{"title":"岗位名称","description":"岗位说明"}，只返回JSON，不要附加其他文本。',
    },
  ]
}

function buildTaskPrompt(role: string) {
  return [
    {
      role: 'system',
      content:
        '你是一个任务生成助手。围绕指定目标岗位，生成5个典型工作任务，每个任务提供一句简短说明。',
    },
    {
      role: 'user',
      content:
        `目标岗位：${role}。\n` +
        '请用JSON数组返回，元素格式：{"title":"任务名称","description":"任务说明"}，只返回JSON，不要附加其他文本。',
    },
  ]
}

function buildSkillPrompt(task: string) {
  return [
    {
      role: 'system',
      content:
        '你是一个技能点生成助手。围绕指定典型工作任务，生成6个相关技能点，名称简洁不超过8个字。',
    },
    {
      role: 'user',
      content:
        `典型工作任务：${task}。\n` +
        '请用JSON数组返回，元素格式：{"title":"技能点"}，只返回JSON，不要附加其他文本。',
    },
  ]
}

function buildSkillDetailPrompt(task: string, skill: string) {
  return [
    {
      role: 'system',
      content:
        '你是一个技能详情生成助手。为给定技能生成技能描述，并给出知识清单与能力清单，每个清单返回6项，名称简洁不超过10个字。',
    },
    {
      role: 'user',
      content:
        `典型工作任务：${task}\n技能点：${skill}\n` +
        '请用JSON对象返回，格式：{"title":"技能名称","description":"技能描述","knowledge":["..."],"abilities":["..."]}，只返回JSON，不要附加其他文本。',
    },
  ]
}

type PlanInput = {
  major: string
  region: string
  tier: string
  role: string
  tasks: string[]
  details: Record<string, Record<string, { knowledge: string[]; abilities: string[] }>>
}
function buildPlanPrompt(p: PlanInput) {
  const summary = {
    major: p.major,
    region: p.region,
    tier: p.tier,
    role: p.role,
    tasks: p.tasks,
    details: p.details,
  }
  return [
    {
      role: 'system',
      content:
        '你是职业规划助手。基于输入信息，生成结构化的职业成长规划文本，分为：岗位简介、学习建议、实训建议、就业建议、实习途径。内容简洁有层次，面向中文用户。',
    },
    {
      role: 'user',
      content:
        `输入信息（JSON）：${JSON.stringify(summary)}\n` +
        '请按以下顺序输出纯文本（不要JSON）：\n' +
        '【岗位简介】\n【学习建议】\n【实训建议】\n【就业建议】\n【实习途径】\n每部分控制在150-250字。',
    },
  ]
}

export async function generateRecommendations(major: string, region?: string, tier?: string) {
  if (!API_KEY || API_KEY === 'REPLACE_WITH_YOUR_DASHSCOPE_API_KEY') {
    return {
      error:
        '缺少 API Key。请在代码中填写 API Key（src/services/llm.ts）。',
    }
  }
  const url = `${BASE_URL}/chat/completions`
  const body = {
    model: MODEL_NAME,
    messages: buildPrompt(major, region, tier),
    temperature: 0.6,
  }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const errText = await res.text()
      if (errText.includes('model_not_found')) {
        const alt = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${API_KEY}`,
          },
          body: JSON.stringify({
            ...body,
            model: 'qwen-plus',
          }),
        })
        if (!alt.ok) {
          return fallback(major, `HTTP ${alt.status}`)
        }
        const altData = await alt.json()
        return parseItems(altData)
      }
      return fallback(major, `HTTP ${res.status}`)
    }
    const data = await res.json()
    return parseItems(data)
  } catch {
    return fallback(major, '网络错误')
  }
}

export async function streamPlan(
  input: PlanInput,
  onText: (chunk: string) => void,
) {
  if (!API_KEY) {
    return { error: '缺少API Key' }
  }
  const url = `${BASE_URL}/chat/completions`
  const body = {
    model: MODEL_NAME,
    messages: buildPlanPrompt(input),
    temperature: 0.4,
    stream: true,
  }
  try {
    let res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const errText = await res.text()
      if (errText.includes('model_not_found')) {
        res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${API_KEY}`,
          },
          body: JSON.stringify({ ...body, model: 'qwen-plus' }),
        })
        if (!res.ok) {
          return { error: `HTTP ${res.status}` }
        }
      } else {
        return { error: `HTTP ${res.status}` }
      }
    }
    const reader = res.body!.getReader()
    const decoder = new TextDecoder('utf-8')
    let buf = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value, { stream: true })
      buf += chunk
      const parts = buf.split('\n\n')
      buf = parts.pop() || ''
      for (const part of parts) {
        const line = part.trim()
        if (!line.startsWith('data:')) continue
        const payload = line.replace(/^data:\s*/, '')
        if (payload === '[DONE]') {
          break
        }
        try {
          const obj = JSON.parse(payload)
          const delta =
            obj?.choices?.[0]?.delta?.content ??
            obj?.choices?.[0]?.message?.content ??
            ''
          if (delta) onText(delta)
        } catch {
          onText('')
        }
      }
    }
    return {}
  } catch {
    return { error: '网络错误' }
  }
}

export async function streamRecommendations(
  major: string,
  region: string,
  tier: string,
  onText: (chunk: string) => void,
) {
  if (!API_KEY) {
    return fallback(major, '缺少API Key')
  }
  const url = `${BASE_URL}/chat/completions`
  const body = {
    model: MODEL_NAME,
    messages: buildPrompt(major, region, tier),
    temperature: 0.6,
    stream: true,
  }
  try {
    let res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const errText = await res.text()
      if (errText.includes('model_not_found')) {
        res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${API_KEY}`,
          },
          body: JSON.stringify({ ...body, model: 'qwen-plus' }),
        })
        if (!res.ok) {
          return fallback(major, `HTTP ${res.status}`)
        }
      } else {
        return fallback(major, `HTTP ${res.status}`)
      }
    }
    const reader = res.body!.getReader()
    const decoder = new TextDecoder('utf-8')
    let buf = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value, { stream: true })
      buf += chunk
      const parts = buf.split('\n\n')
      buf = parts.pop() || ''
      for (const part of parts) {
        const line = part.trim()
        if (!line.startsWith('data:')) continue
        const payload = line.replace(/^data:\s*/, '')
        if (payload === '[DONE]') {
          break
        }
        try {
          const obj = JSON.parse(payload)
          const delta =
            obj?.choices?.[0]?.delta?.content ??
            obj?.choices?.[0]?.message?.content ??
            ''
          if (delta) {
            onText(delta)
          }
        } catch {
          // ignore
        }
      }
    }
    return
  } catch {
    return fallback(major, '网络错误')
  }
}

export async function streamTasks(
  role: string,
  onText: (chunk: string) => void,
) {
  if (!API_KEY) {
    return { error: '缺少API Key' }
  }
  const url = `${BASE_URL}/chat/completions`
  const body = {
    model: MODEL_NAME,
    messages: buildTaskPrompt(role),
    temperature: 0.4,
    stream: true,
  }
  try {
    let res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const errText = await res.text()
      if (errText.includes('model_not_found')) {
        res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${API_KEY}`,
          },
          body: JSON.stringify({ ...body, model: 'qwen-plus' }),
        })
        if (!res.ok) {
          return { error: `HTTP ${res.status}` }
        }
      } else {
        return { error: `HTTP ${res.status}` }
      }
    }
    const reader = res.body!.getReader()
    const decoder = new TextDecoder('utf-8')
    let buf = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value, { stream: true })
      buf += chunk
      const parts = buf.split('\n\n')
      buf = parts.pop() || ''
      for (const part of parts) {
        const line = part.trim()
        if (!line.startsWith('data:')) continue
        const payload = line.replace(/^data:\s*/, '')
        if (payload === '[DONE]') {
          break
        }
        try {
          const obj = JSON.parse(payload)
          const delta =
            obj?.choices?.[0]?.delta?.content ??
            obj?.choices?.[0]?.message?.content ??
            ''
          if (delta) onText(delta)
        } catch {
          // ignore
        }
      }
    }
    return {}
  } catch {
    return { error: '网络错误' }
  }
}

export async function streamSkills(
  task: string,
  onText: (chunk: string) => void,
) {
  if (!API_KEY) {
    return { error: '缺少API Key' }
  }
  const url = `${BASE_URL}/chat/completions`
  const body = {
    model: MODEL_NAME,
    messages: buildSkillPrompt(task),
    temperature: 0.4,
    stream: true,
  }
  try {
    let res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const errText = await res.text()
      if (errText.includes('model_not_found')) {
        res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${API_KEY}`,
          },
          body: JSON.stringify({ ...body, model: 'qwen-plus' }),
        })
        if (!res.ok) {
          return { error: `HTTP ${res.status}` }
        }
      } else {
        return { error: `HTTP ${res.status}` }
      }
    }
    const reader = res.body!.getReader()
    const decoder = new TextDecoder('utf-8')
    let buf = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value, { stream: true })
      buf += chunk
      const parts = buf.split('\n\n')
      buf = parts.pop() || ''
      for (const part of parts) {
        const line = part.trim()
        if (!line.startsWith('data:')) continue
        const payload = line.replace(/^data:\s*/, '')
        if (payload === '[DONE]') {
          break
        }
        try {
          const obj = JSON.parse(payload)
          const delta =
            obj?.choices?.[0]?.delta?.content ??
            obj?.choices?.[0]?.message?.content ??
            ''
          if (delta) onText(delta)
        } catch {
          // ignore
        }
      }
    }
    return {}
  } catch {
    return { error: '网络错误' }
  }
}

export async function streamSkillDetail(
  task: string,
  skill: string,
  onText: (chunk: string) => void,
) {
  if (!API_KEY) {
    return { error: '缺少API Key' }
  }
  const url = `${BASE_URL}/chat/completions`
  const body = {
    model: MODEL_NAME,
    messages: buildSkillDetailPrompt(task, skill),
    temperature: 0.4,
    stream: true,
  }
  try {
    let res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const errText = await res.text()
      if (errText.includes('model_not_found')) {
        res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${API_KEY}`,
          },
          body: JSON.stringify({ ...body, model: 'qwen-plus' }),
        })
        if (!res.ok) {
          return { error: `HTTP ${res.status}` }
        }
      } else {
        return { error: `HTTP ${res.status}` }
      }
    }
    const reader = res.body!.getReader()
    const decoder = new TextDecoder('utf-8')
    let buf = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value, { stream: true })
      buf += chunk
      const parts = buf.split('\n\n')
      buf = parts.pop() || ''
      for (const part of parts) {
        const line = part.trim()
        if (!line.startsWith('data:')) continue
        const payload = line.replace(/^data:\s*/, '')
        if (payload === '[DONE]') {
          break
        }
        try {
          const obj = JSON.parse(payload)
          const delta =
            obj?.choices?.[0]?.delta?.content ??
            obj?.choices?.[0]?.message?.content ??
            ''
          if (delta) onText(delta)
        } catch {
          onText('')
        }
      }
    }
    return {}
  } catch {
    return { error: '网络错误' }
  }
}

type ChatResp = {
  choices?: Array<{
    message?: { role?: string; content?: string }
    delta?: { content?: string }
  }>
}
function parseItems(resp: ChatResp) {
  const content =
    resp?.choices?.[0]?.message?.content ??
    resp?.choices?.[0]?.delta?.content ??
    ''
  const jsonMatch =
    content.match(/```json([\s\S]*?)```/i)?.[1] ??
    content.match(/\[([\s\S]*?)\]/)?.[0] ??
    content
  const arr = JSON.parse(jsonMatch) as Recommendation[]
  return { items: arr }
}

function fallback(major: string, reason?: string) {
  const m = (major || '').toLowerCase()
  let items: Recommendation[]
  if (m.includes('软') || m.includes('software') || m.includes('cs')) {
    items = [
      {
        title: '供应链规划师',
        description:
          '制定与优化供应链计划，含需求预测、库存与物流协同，提升整体效率。',
      },
      {
        title: '供应链数据分析师',
        description:
          '采集与分析供应链数据，优化流程与采购计划，支持运营决策与评估。',
      },
      {
        title: '供应链库存分析师',
        description:
          '监控库存水平与结构，提升周转率，减少滞销与缺货，保障运营稳定。',
      },
    ]
  } else {
    items = [
      {
        title: '运营分析师',
        description:
          '分析业务指标与流程表现，提出优化建议，推动降本增效与质量提升。',
      },
      {
        title: '产品运营专员',
        description:
          '负责品类策略与生命周期管理，协调供应与渠道，提升转化与复购。',
      },
      {
        title: '物流协调专员',
        description:
          '对接仓配与运输资源，优化路径与时效，保障订单履约体验。',
      },
    ]
  }
  return { items, error: reason }
}
