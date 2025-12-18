import * as fs from "fs"
import * as path from "path"
import * as os from "os"
import * as crypto from "crypto"
import { getSummary } from "../file/tracking.js"

const THREADS_DIR = path.join(os.homedir(), ".agenode", "threads")

function ensureThreadsDir() {
  if (!fs.existsSync(THREADS_DIR)) {
    fs.mkdirSync(THREADS_DIR, { recursive: true })
  }
}

function generateId() {
  return crypto.randomBytes(4).toString("hex")
}

export function createThread(provider, model) {
  ensureThreadsDir()
  
  const id = generateId()
  const thread = {
    id,
    provider,
    model,
    messages: [],
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    summary: {
      title: null,
      files: 0,
      additions: 0,
      deletions: 0,
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  
  return thread
}

export function saveThread(thread, sessionID = null) {
  ensureThreadsDir()
  
  thread.updatedAt = new Date().toISOString()
  
  // Update summary with file tracking info
  if (sessionID) {
    const fileSummary = getSummary(sessionID)
    thread.summary = {
      ...thread.summary,
      files: fileSummary.files,
      additions: fileSummary.additions,
      deletions: fileSummary.deletions,
    }
  }
  
  // Generate title from first user message if not set
  if (!thread.summary?.title && thread.messages?.length > 0) {
    const firstUser = thread.messages.find(m => m.role === "user")
    if (firstUser) {
      const content = typeof firstUser.content === "string" ? firstUser.content : ""
      thread.summary.title = content.slice(0, 60) + (content.length > 60 ? "..." : "")
    }
  }
  
  const filePath = path.join(THREADS_DIR, `${thread.id}.json`)
  fs.writeFileSync(filePath, JSON.stringify(thread, null, 2))
  
  return thread
}

export function loadThread(id) {
  ensureThreadsDir()
  
  const filePath = path.join(THREADS_DIR, `${id}.json`)
  
  if (!fs.existsSync(filePath)) {
    return null
  }
  
  try {
    const data = fs.readFileSync(filePath, "utf-8")
    return JSON.parse(data)
  } catch {
    return null
  }
}

export function deleteThread(id) {
  ensureThreadsDir()
  
  const filePath = path.join(THREADS_DIR, `${id}.json`)
  
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath)
    return true
  }
  
  return false
}

export function listThreads() {
  ensureThreadsDir()
  
  const files = fs.readdirSync(THREADS_DIR).filter(f => f.endsWith(".json"))
  
  const threads = files.map(f => {
    try {
      const data = fs.readFileSync(path.join(THREADS_DIR, f), "utf-8")
      const thread = JSON.parse(data)
      return {
        id: thread.id,
        provider: thread.provider,
        model: thread.model,
        messageCount: thread.messages?.length || 0,
        usage: thread.usage,
        createdAt: thread.createdAt,
        updatedAt: thread.updatedAt,
        preview: getThreadPreview(thread),
      }
    } catch {
      return null
    }
  }).filter(Boolean)
  
  threads.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
  
  return threads
}

function getThreadPreview(thread) {
  // Use saved title if available
  if (thread.summary?.title) {
    return thread.summary.title
  }
  
  const userMessage = thread.messages?.find(m => m.role === "user")
  if (userMessage) {
    const content = userMessage.content || ""
    return content.length > 50 ? content.slice(0, 50) + "..." : content
  }
  return "(empty)"
}

export function getThreadSummary(thread) {
  const summary = thread.summary || {}
  const usage = thread.usage || {}
  
  return {
    id: thread.id,
    title: summary.title || getThreadPreview(thread),
    messages: thread.messages?.length || 0,
    tokens: usage.totalTokens || 0,
    files: summary.files || 0,
    additions: summary.additions || 0,
    deletions: summary.deletions || 0,
    provider: thread.provider,
    model: thread.model,
    createdAt: thread.createdAt,
    updatedAt: thread.updatedAt,
  }
}

export function threadToSession(thread) {
  return {
    messages: thread.messages || [],
    usage: thread.usage || { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    
    addUser(content) {
      this.messages.push({ role: "user", content })
    },
    
    addAssistant(content) {
      this.messages.push({ role: "assistant", content })
    },
    
    addUsage(usage) {
      if (usage) {
        this.usage.promptTokens += usage.promptTokens || 0
        this.usage.completionTokens += usage.completionTokens || 0
        this.usage.totalTokens += usage.totalTokens || 0
      }
    },
    
    getUsage() {
      return { ...this.usage }
    },
    
    getMessages() {
      return [...this.messages]
    },
    
    clear() {
      this.messages = []
      this.usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 }
    },
  }
}

export function sessionToThread(session, thread) {
  thread.messages = session.getMessages()
  thread.usage = session.getUsage()
  return thread
}
