import dotenv from 'dotenv'
import { existsSync } from 'node:fs'
import cors from 'cors'
import express from 'express'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const mode = process.env.NODE_ENV === 'production' ? 'production' : 'development'
for (const p of ['.env', `.env.${mode}`, `.env.${mode}.local`, '.env.local']) {
  if (existsSync(p)) dotenv.config({ path: p, override: true })
}

const PORT = Number(process.env.LLM_SERVER_PORT || process.env.PORT || 3001)
const UPSTREAM_BASE = (
  process.env.LLM_UPSTREAM_ORIGIN || 'https://api.groq.com/openai/v1'
).replace(/\/+$/, '')
const API_KEY = process.env.LLM_API_KEY

const app = express()
app.disable('x-powered-by')

app.use(
  cors({
    origin: [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:4173',
      'http://127.0.0.1:4173'
    ],
    credentials: true
  })
)

app.use(express.json({ limit: '4mb' }))

app.post('/v1/chat/completions', async (req, res) => {
  if (!API_KEY) {
    res.status(500).json({
      error: 'LLM_API_KEY is not set (server-side only; see .env.example)'
    })
    return
  }

  const url = `${UPSTREAM_BASE}/chat/completions`

  try {
    const upstream = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
        'Accept': 'application/json',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'X-Forwarded-For': req.ip,
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Site': 'same-site',
      },
      body: JSON.stringify(req.body)
    })

    res.status(upstream.status)
    upstream.headers.forEach((value, name) => {
      const lower = name.toLowerCase()
      if (
        ['content-encoding', 'content-length', 'transfer-encoding'].includes(
          lower
        )
      ) {
        return
      }
      res.setHeader(name, value)
    })

    if (!upstream.body) {
      res.end()
      return
    }

    await pipeline(Readable.fromWeb(upstream.body), res)
  } catch (err) {
    console.error('[llm-proxy]', err)
    if (!res.headersSent) {
      res.status(502).json({ error: 'Upstream request failed' })
    } else {
      res.destroy(err)
    }
  }
})

app.listen(PORT, () => {
  console.log(`[llm-proxy] http://127.0.0.1:${PORT} → ${UPSTREAM_BASE}/chat/completions`)
})
