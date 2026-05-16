import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

const LLM_PROXY_PREFIX = '/llm-proxy'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const llmDevProxyTarget =
    env.LLM_DEV_PROXY_TARGET || 'http://127.0.0.1:3001'

  return {
    plugins: [vue({ include: [/\.vue$/, /\.VUE$/] })],
    server: {
      proxy: {
        [LLM_PROXY_PREFIX]: {
          target: llmDevProxyTarget,
          changeOrigin: true,
          secure: false,
          rewrite: (path) => path.replace(new RegExp(`^${LLM_PROXY_PREFIX}`), '')
        }
      }
    }
  }
})
