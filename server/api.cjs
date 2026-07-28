// Minimal API server to call DashScope securely without exposing keys to the browser
// Endpoint: POST /api/recommend  Body: { major: string }
// Env vars: DASHSCOPE_API_KEY, DASHSCOPE_BASE_URL, DASHSCOPE_MODEL

const http = require('http')

const PORT = process.env.PORT ? Number(process.env.PORT) : 8787
const BASE_URL =
  process.env.DASHSCOPE_BASE_URL ||
  'https://dashscope.aliyuncs.com/compatible-mode/v1'
const MODEL =
  process.env.DASHSCOPE_MODEL || 'qwen3-next-80b-a3b-instruct'
const API_KEY =
  process.env.DASHSCOPE_API_KEY || '替换成你自己的'

function buildPrompt(major) {
  return [
    {
      role: 'system',
      content:
        '你是一个职业推荐助手。根据用户的专业方向，推荐3个匹配度高的目标岗位，并给出简洁的岗位说明。',
    },
    {
      role: 'user',
      content:
        `用户的专业方向为：${major}。\n` +
        '请用JSON数组返回，元素格式：{"title":"岗位名称","description":"岗位说明"}，只返回JSON，不要附加其他文本。',
    },
  ]
}

async function handleRecommend(req, res) {
  if (!API_KEY) {
    res.writeHead(500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: '缺少DASHSCOPE_API_KEY，请在server/api.cjs中填写API Key' }))
    return
  }
  let body = ''
  req.on('data', (chunk) => (body += chunk))
  req.on('end', async () => {
    try {
      const { major } = JSON.parse(body || '{}')
      const resp = await fetch(`${BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({
          model: MODEL,
          messages: buildPrompt(major || ''),
          temperature: 0.6,
        }),
      })
      if (!resp.ok) {
        res.writeHead(resp.status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: `HTTP ${resp.status}` }))
        return
      }
      const data = await resp.json()
      const content =
        data?.choices?.[0]?.message?.content ??
        data?.choices?.[0]?.delta?.content ??
        ''
      let arr
      try {
        const jsonMatch =
          content.match(/```json([\s\S]*?)```/i)?.[1] ??
          content.match(/\[([\s\S]*?)\]/)?.[0] ??
          content
        arr = JSON.parse(jsonMatch)
      } catch {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: '解析失败' }))
        return
      }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(arr))
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: '请求失败' }))
    }
  })
}

const server = http.createServer((req, res) => {
  const { method, url } = req
  if (method === 'POST' && url === '/api/recommend') {
    handleRecommend(req, res)
    return
  }
  res.writeHead(404, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ error: 'Not Found' }))
})

server.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT}`)
})
