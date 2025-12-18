/**
 * Session summary system
 * - Generates titles for conversations
 * - Summarizes conversation content
 * - Tracks file changes (additions/deletions)
 */

import { getHistory, getSummary as getFileSummary } from "../file/tracking.js"

/**
 * Generate a title for a conversation based on first user message
 */
export async function generateTitle(messages, provider) {
  const firstUserMessage = messages.find(m => m.role === "user")
  if (!firstUserMessage) return "New conversation"
  
  const content = typeof firstUserMessage.content === "string" 
    ? firstUserMessage.content 
    : JSON.stringify(firstUserMessage.content)
  
  // If no provider, create simple title from content
  if (!provider) {
    return content.slice(0, 50) + (content.length > 50 ? "..." : "")
  }
  
  // Use LLM to generate title
  try {
    const response = await provider.complete([
      { role: "system", content: "Generate a short title (max 50 chars) for this conversation. Output only the title, nothing else." },
      { role: "user", content: content.slice(0, 500) }
    ])
    return response.trim().slice(0, 50)
  } catch {
    return content.slice(0, 50) + (content.length > 50 ? "..." : "")
  }
}

/**
 * Summarize a conversation for context compaction
 */
export async function summarizeConversation(messages, provider) {
  if (!provider) {
    return createBasicSummary(messages)
  }
  
  try {
    const response = await provider.complete([
      { 
        role: "system", 
        content: `Summarize this conversation concisely. Focus on:
- What task was requested
- What actions were taken
- What files were modified
- Current state and any pending work
Keep it under 500 words.` 
      },
      ...messages.slice(-20), // Last 20 messages for context
      { role: "user", content: "Summarize the conversation above." }
    ])
    return response.trim()
  } catch {
    return createBasicSummary(messages)
  }
}

/**
 * Create a basic summary without LLM
 */
function createBasicSummary(messages) {
  const userMessages = messages.filter(m => m.role === "user")
  const toolCalls = messages.filter(m => m.role === "tool" || m.tool_calls)
  
  const parts = []
  
  if (userMessages.length > 0) {
    const first = userMessages[0].content
    parts.push(`Task: ${typeof first === "string" ? first.slice(0, 100) : "Complex request"}`)
  }
  
  if (toolCalls.length > 0) {
    parts.push(`Actions: ${toolCalls.length} tool calls`)
  }
  
  parts.push(`Messages: ${messages.length}`)
  
  return parts.join("\n")
}

/**
 * Get diff summary for a session
 */
export function getDiffSummary(sessionID) {
  return getFileSummary(sessionID)
}

/**
 * Calculate token estimate for a message
 */
export function estimateTokens(text) {
  if (!text) return 0
  // Rough estimate: ~4 chars per token
  return Math.ceil(text.length / 4)
}

/**
 * Calculate total tokens in messages
 */
export function calculateMessageTokens(messages) {
  let total = 0
  
  for (const msg of messages) {
    if (typeof msg.content === "string") {
      total += estimateTokens(msg.content)
    } else if (Array.isArray(msg.content)) {
      for (const part of msg.content) {
        if (part.type === "text") {
          total += estimateTokens(part.text)
        }
      }
    }
    
    // Tool calls
    if (msg.tool_calls) {
      for (const tc of msg.tool_calls) {
        total += estimateTokens(tc.function?.arguments || "")
      }
    }
  }
  
  return total
}

/**
 * Get session statistics
 */
export function getSessionStats(messages, sessionID) {
  const fileSummary = getFileSummary(sessionID)
  const tokens = calculateMessageTokens(messages)
  
  const userCount = messages.filter(m => m.role === "user").length
  const assistantCount = messages.filter(m => m.role === "assistant").length
  const toolCount = messages.filter(m => m.role === "tool").length
  
  return {
    messages: {
      total: messages.length,
      user: userCount,
      assistant: assistantCount,
      tool: toolCount,
    },
    tokens: {
      estimated: tokens,
    },
    files: fileSummary,
  }
}

/**
 * Create a conversation summary object
 */
export function createSummary(sessionID, messages, title = null) {
  const stats = getSessionStats(messages, sessionID)
  
  return {
    title: title || "Untitled",
    messageCount: messages.length,
    tokenEstimate: stats.tokens.estimated,
    files: stats.files,
    createdAt: new Date().toISOString(),
  }
}

export default {
  generateTitle,
  summarizeConversation,
  getDiffSummary,
  estimateTokens,
  calculateMessageTokens,
  getSessionStats,
  createSummary,
}
