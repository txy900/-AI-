import axios from 'axios'

function normalizeBaseUrl(url) {
  return String(url || '').replace(/\/+$/, '')
}

function chatCompletionsUrl() {
  const base = normalizeBaseUrl(import.meta.env.VITE_GROQ_BASE_URL)
  if (!base) {
    throw new Error('VITE_GROQ_BASE_URL is not set')
  }
  return `${base}/chat/completions`
}

function streamRequestHeaders() {
  return {
    'Content-Type': 'application/json'
  }
}

const instance = axios.create({
  baseURL: import.meta.env.VITE_GROQ_BASE_URL,
  timeout: 15000
})

instance.interceptors.response.use((res) => res, (err) => Promise.reject(err))

/**
 * OpenAI 兼容流式聊天：浏览器只请求 VITE_GROQ_BASE_URL（开发时为同源 /llm-proxy），鉴权由 Express 代理注入。
 */
export function streamChatCompletionsRequest(body, { signal } = {}) {
  return fetch(chatCompletionsUrl(), {
    method: 'POST',
    headers: streamRequestHeaders(),
    body: JSON.stringify({ ...body, stream: true }),
    signal
  })
}

/**
 * 解析 SSE data: 行，产出增量文本片段。
 */
export async function* consumeChatCompletionStream(response) {
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`)
  }
  if (!response.body) {
    throw new Error('No response body')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''

    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') continue
      try {
        const json = JSON.parse(data)
        const txt = json.choices?.[0]?.delta?.content || ''
        if (txt) yield txt
      } catch {
        // ignore partial JSON lines
      }
    }
  }
}

export const chat = async (data) => {
  return await instance.post('/chat/completions', data)
}

export default instance
