const BASE_URL = process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const MODEL = process.env.DASHSCOPE_MODEL || 'Qwen3-Next-80B-A3B-Instruct'
const KEY = process.env.DASHSCOPE_API_KEY || ''
if (!KEY) {
  console.error('Missing DASHSCOPE_API_KEY（请在scripts/test-dashscope.cjs中填写API Key）')
  process.exit(1)
}
const url = `${BASE_URL}/chat/completions`
const body = {
  model: MODEL,
  messages: [
    { role: 'system', content: '你是一个简洁助手' },
    { role: 'user', content: '用JSON返回一个岗位示例，包含title和description' },
  ],
  temperature: 0.2,
}
;(async () => {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${KEY}`,
    },
    body: JSON.stringify(body),
  })
  console.log('status:', res.status)
  const text = await res.text()
  console.log(text.slice(0, 500))
})()
