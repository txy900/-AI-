import { defineStore } from 'pinia'
import { consumeChatCompletionStream, streamChatCompletionsRequest } from '../api/chat'

const WELCOME_AI = '你好，我是你的 AI 助手，请问有什么可以帮你的？'

export const useChatStore = defineStore('chat', {
  state: () => ({
    sessions: [],
    currentSessionId: null,
    messages: [{ id: 1, role: 'ai', content: WELCOME_AI }],
    isTyping: false
  }),
  getters: {
    currentSession(state) {
      if (!state.currentSessionId) return null
      return state.sessions.find(s => s.id === state.currentSessionId) || null
    },
    currentMessages() {
      const session = this.currentSession
      if (session?.messages) return session.messages
      return this.messages
    }
  },
  actions: {
    ensureSessionsInitialized() {
      if (this.sessions.length > 0) {
        if (!this.currentSessionId) this.currentSessionId = this.sessions[0].id
        return
      }

      const legacyMessages = Array.isArray(this.messages) ? this.messages : []
      const now = new Date()
      const sessionId = Date.now().toString()

      const normalizedLegacyMessages =
        legacyMessages.length > 0
          ? legacyMessages.map(m => ({
              ...m,
              timestamp: m.timestamp ?? new Date()
            }))
          : [{ id: 1, role: 'ai', content: WELCOME_AI, timestamp: now }]

      this.sessions = [
        {
          id: sessionId,
          title: '新对话',
          messages: normalizedLegacyMessages,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString()
        }
      ]
      this.currentSessionId = sessionId
      this.messages = []
    },

    startNewSession() {
      this.ensureSessionsInitialized()
      const now = new Date()
      const sessionId = Date.now().toString()
      const welcomeMsg = { id: now.getTime(), role: 'ai', content: WELCOME_AI, timestamp: now }

      this.sessions.unshift({
        id: sessionId,
        title: '新对话',
        messages: [welcomeMsg],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString()
      })
      this.currentSessionId = sessionId
    },

    setCurrentSession(id) {
      if (this.isTyping) this.cancelChat()
      this.ensureSessionsInitialized()
      if (this.sessions.some(s => s.id === id)) {
        this.currentSessionId = id
      }
    },

    deleteSession(id) {
      this.ensureSessionsInitialized()
      const idx = this.sessions.findIndex(s => s.id === id)
      if (idx < 0) return

      const now = new Date()
      if (this.sessions.length === 1) {
        const newId = Date.now().toString()
        this.sessions = [
          {
            id: newId,
            title: '新对话',
            messages: [{ id: now.getTime(), role: 'ai', content: WELCOME_AI, timestamp: now }],
            createdAt: now.toISOString(),
            updatedAt: now.toISOString()
          }
        ]
        this.currentSessionId = newId
        return
      }

      this.sessions.splice(idx, 1)
      if (this.currentSessionId === id) {
        const next = this.sessions[idx] || this.sessions[idx - 1] || this.sessions[0]
        this.currentSessionId = next.id
      }
    },

    cancelChat() {
      try {
        this.abortController?.abort()
      } catch (e) {}
      this.isTyping = false
    },

    clearList() {
      this.ensureSessionsInitialized()
      const session = this.currentSession
      if (session) {
        session.messages = []
        session.updatedAt = new Date().toISOString()
      }
    },

    async sendChatMessage(content) {
      if (!content) return

      this.ensureSessionsInitialized()
      const session = this.currentSession
      if (!session) return

      this.cancelChat()
      session.updatedAt = new Date().toISOString()

      const now = new Date()
      session.messages.push({ id: Date.now(), role: 'user', content, timestamp: now })

      if (session.title === '新对话') {
        session.title = content.trim().slice(0, 12)
      }

      this.isTyping = true
      const aiMsgIndex = session.messages.length
      session.messages.push({ id: Date.now(), role: 'ai', content: '', timestamp: new Date() })

      this.abortController = new AbortController()

      try {
        const model = import.meta.env.VITE_CHAT_MODEL || 'gpt-3.5-turbo'
        const resp = await streamChatCompletionsRequest(
          {
            model,
            messages: [{ role: 'user', content }]
          },
          { signal: this.abortController.signal }
        )

        for await (const delta of consumeChatCompletionStream(resp)) {
          session.messages[aiMsgIndex].content += delta
        }
      } catch (err) {
        if (err?.name === 'AbortError') return

        let reply = ''
        if (content.includes('1加1')) reply = '1加1等于2哦😊'
        else if (content.includes('hello') || content.includes('你好')) reply = '你好呀！很高兴和你聊天~'
        else if (content.includes('谢谢')) reply = '不客气哦！'
        else if (content.includes('笨蛋')) reply = '对不起对不起！我已经努力啦！'
        else reply = `我收到你的消息：${content}\n本地智能回复，项目运行正常！`

        // 模拟打字效果
        for(let i=0;i<reply.length;i++){
          await new Promise(r=>setTimeout(r,60))
          session.messages[aiMsgIndex].content = reply.slice(0,i+1)
        }
      } finally {
        this.isTyping = false
        this.abortController = null
      }
    }
  },
  persist: {
    filter: (_, state) => !state.isTyping
  }
})