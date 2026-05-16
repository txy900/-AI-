# AI Chat App

一个基于 Vue 3 + Vite 的简单聊天应用。聊天请求经 **Express 代理** 转发到上游，**API Key 只放在服务端**（`.env` 中的 `LLM_API_KEY`），不会打进前端包。

## 本地开发

1. 复制 [`.env.example`](.env.example) 为 **`.env`**，或直接在 **`.env.development`** 中填写 **`LLM_API_KEY`**、**`LLM_UPSTREAM_ORIGIN`**（如 OpenAI：`https://api.openai.com/v1`，Groq：`https://api.groq.com/openai/v1`）。Express 会按顺序加载 `.env`、`.env.development` 等（见 `server/index.js`）。
2. 复制 [`.env.development.example`](.env.development.example) 为 **`.env.development`**（或按需合并进 `.env` 中的 `VITE_*` 项）。
3. 执行 **`npm run dev`**：会并行启动 **Vite（5173）** 与 **Express（3001）**。浏览器请求 `/llm-proxy/v1/...` → Vite 转发到 Express → Express 带密钥请求上游。

单独启动：`npm run dev:vite` / `npm run dev:server`。

## 环境变量说明

| 变量 | 作用域 | 说明 |
|------|--------|------|
| `LLM_API_KEY` | 服务端 | 上游 LLM 的密钥，**勿**使用 `VITE_` 前缀 |
| `LLM_UPSTREAM_ORIGIN` | 服务端 | 上游 API 根路径（到 `/v1` 为止，不含 `/chat/completions`） |
| `LLM_SERVER_PORT` | 服务端 | Express 端口，默认 `3001` |
| `VITE_GROQ_BASE_URL` | 前端 | 开发建议 `/llm-proxy/v1`；生产填你的 HTTPS 根路径 |
| `VITE_CHAT_MODEL` | 前端 | 模型名 |
| `LLM_DEV_PROXY_TARGET` | Vite | 开发时代理目标，默认 `http://127.0.0.1:3001` |

### 401 / CORS

- **401**：检查根目录 `.env` 里 `LLM_API_KEY`、`LLM_UPSTREAM_ORIGIN` 是否与上游一致。
- **CORS**：开发时前端应使用 `/llm-proxy/v1`，不要浏览器直连第三方域名。

### 生产构建

静态资源部署后，仍需在同源或网关后提供与开发类似的 **POST `/v1/chat/completions` 代理**（可用同一 Express 或 Nginx），且在生产环境注入 `LLM_API_KEY`。勿把 `LLM_*` 写进以 `VITE_` 开头的变量。

## 通用示例（`.env` 片段）

```env
LLM_API_KEY=sk-...
LLM_UPSTREAM_ORIGIN=https://api.groq.com/openai/v1
LLM_SERVER_PORT=3001
```

```env
VITE_GROQ_BASE_URL=/llm-proxy/v1
VITE_CHAT_MODEL=gpt-3.5-turbo
```
