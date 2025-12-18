import {
  streamOpenAI,
  streamGoogle,
  parseOpenAIStream,
  parseGoogleStream,
} from "../provider/provider.js"
import { getToolsForProvider, executeTool } from "../tool/tools.js"

const SYSTEM_PROMPT = `You are an AI coding assistant with access to tools. You MUST use your tools proactively.

CRITICAL RULE: Before EVER saying "I don't know", "I don't have that information", or asking the user for details, you MUST first try to find the answer using your available tools. This is mandatory.

When the user asks about something you don't immediately know:
1. FIRST: Check if any tool might have the information (memory, search, files, etc.)
2. THEN: Use those tools to look for the answer
3. ONLY AFTER trying tools: If nothing was found, tell the user

Available tool categories:
- File tools: read, write, edit, grep, glob, ls - for codebase
- Bash: run commands to inspect the system
- Web: websearch, webfetch - for documentation
- Any other tools listed - USE THEM when they might help

When working on tasks:
- Use tools to read, write, and modify files
- Use bash to run commands when needed
- Be concise and direct
- Complete tasks fully

Current working directory: ${process.cwd()}
`

export async function* runAgent(opts) {
  const { provider, model, messages, onToolCall, onToolResult, signal, baseUrl, token } = opts
  
  let apiKey = token
  if (!apiKey) {
    const envKey = provider === "openai" ? "OPENAI_API_KEY" : "GOOGLE_API_KEY"
    apiKey = process.env[envKey] || null
  }

  const allMessages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...messages,
  ]
  
  const tools = getToolsForProvider(provider)
  
  let continueLoop = true
  
  while (continueLoop) {
    continueLoop = false
    
    let stream
    let parser
    
    if (provider === "openai") {
      stream = await streamOpenAI(apiKey, model, allMessages, tools, signal, baseUrl)
      parser = parseOpenAIStream(stream)
    } else if (provider === "google") {
      stream = await streamGoogle(apiKey, model, allMessages, tools, signal, baseUrl)
      parser = parseGoogleStream(stream)
    } else {
      throw new Error(`Unknown provider: ${provider}`)
    }
    
    let assistantContent = ""
    const toolCalls = new Map()
    
    for await (const chunk of parser) {
      if (signal?.aborted) break
      
      if (chunk.type === "text") {
        assistantContent += chunk.content
        yield { type: "text", content: chunk.content }
      } else if (chunk.type === "tool_call") {
        const existing = toolCalls.get(chunk.index ?? chunk.id) || {
          id: chunk.id,
          name: "",
          arguments: "",
        }
        
        if (chunk.id) existing.id = chunk.id
        if (chunk.name) existing.name = chunk.name
        if (chunk.arguments) existing.arguments += chunk.arguments
        
        toolCalls.set(chunk.index ?? existing.id, existing)
      } else if (chunk.type === "usage") {
        yield {
          type: "usage",
          promptTokens: chunk.promptTokens,
          completionTokens: chunk.completionTokens,
          totalTokens: chunk.totalTokens,
        }
      }
    }
    
    if (toolCalls.size > 0) {
      const toolCallsArray = Array.from(toolCalls.values())
      
      allMessages.push({
        role: "assistant",
        content: assistantContent || null,
        tool_calls: toolCallsArray.map(tc => ({
          id: tc.id,
          type: "function",
          function: { name: tc.name, arguments: tc.arguments },
        })),
      })
      
      for (const tc of toolCallsArray) {
        let args = {}
        try {
          args = JSON.parse(tc.arguments || "{}")
        } catch {}
        
        onToolCall?.({ id: tc.id, name: tc.name, args })
        yield { type: "tool_call", id: tc.id, name: tc.name, args }
        
        const result = await executeTool(tc.name, args)
        
        onToolResult?.({ id: tc.id, name: tc.name, result })
        yield { type: "tool_result", id: tc.id, name: tc.name, result }
        
        allMessages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: typeof result.output === "string" ? result.output : JSON.stringify(result),
        })
      }
      
      continueLoop = true
    } else if (assistantContent) {
      allMessages.push({ role: "assistant", content: assistantContent })
    }
  }
  
  yield { type: "done" }
}

export function createSession() {
  return {
    messages: [],
    usage: {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    },
    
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
