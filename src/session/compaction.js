/**
 * Context compaction system
 * - Prunes old tool outputs to save tokens
 * - Summarizes long conversations
 * - Manages context window limits
 */

import { estimateTokens, summarizeConversation } from "./summary.js"

// Default limits
const CONTEXT_LIMIT = 128000      // Max context tokens
const OUTPUT_RESERVE = 8000       // Reserve for output
const PRUNE_MINIMUM = 20000       // Min tokens to prune
const PRUNE_PROTECT = 40000       // Protect recent tokens

/**
 * Check if context is overflowing
 */
export function isOverflow(messages, contextLimit = CONTEXT_LIMIT) {
  const tokens = calculateTotalTokens(messages)
  const usable = contextLimit - OUTPUT_RESERVE
  return tokens > usable
}

/**
 * Calculate total tokens in messages
 */
function calculateTotalTokens(messages) {
  let total = 0
  
  for (const msg of messages) {
    if (typeof msg.content === "string") {
      total += estimateTokens(msg.content)
    } else if (Array.isArray(msg.content)) {
      for (const part of msg.content) {
        if (part.text) total += estimateTokens(part.text)
      }
    }
    
    if (msg.tool_calls) {
      for (const tc of msg.tool_calls) {
        total += estimateTokens(tc.function?.arguments || "")
      }
    }
  }
  
  return total
}

/**
 * Prune old tool outputs to reduce context size
 * Keeps recent outputs, replaces old ones with "[PRUNED]"
 */
export function pruneToolOutputs(messages, opts = {}) {
  const { protectTokens = PRUNE_PROTECT, minimumPrune = PRUNE_MINIMUM } = opts
  
  const result = []
  let totalToolTokens = 0
  let prunedTokens = 0
  
  // First pass: calculate total tool output tokens
  const toolOutputs = []
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]
    if (msg.role === "tool") {
      const tokens = estimateTokens(msg.content)
      toolOutputs.push({ index: i, tokens, content: msg.content })
      totalToolTokens += tokens
    }
  }
  
  // Calculate how many tokens to prune
  const toPruneTarget = Math.max(0, totalToolTokens - protectTokens)
  
  if (toPruneTarget < minimumPrune) {
    // Not enough to prune
    return { messages, prunedTokens: 0 }
  }
  
  // Prune oldest tool outputs first
  const toPrune = new Set()
  let accumulated = 0
  
  for (const output of toolOutputs) {
    if (accumulated >= toPruneTarget) break
    toPrune.add(output.index)
    accumulated += output.tokens
    prunedTokens += output.tokens
  }
  
  // Second pass: create pruned messages
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]
    
    if (toPrune.has(i)) {
      result.push({
        ...msg,
        content: "[TOOL OUTPUT PRUNED]",
        _pruned: true,
      })
    } else {
      result.push(msg)
    }
  }
  
  return { messages: result, prunedTokens }
}

/**
 * Compact conversation by summarizing old messages
 */
export async function compactConversation(messages, provider, opts = {}) {
  const { keepRecent = 10 } = opts
  
  if (messages.length <= keepRecent) {
    return { messages, compacted: false }
  }
  
  // Split into old and recent
  const oldMessages = messages.slice(0, -keepRecent)
  const recentMessages = messages.slice(-keepRecent)
  
  // Summarize old messages
  const summary = await summarizeConversation(oldMessages, provider)
  
  // Create compacted message list
  const compacted = [
    {
      role: "system",
      content: `[CONVERSATION SUMMARY]\n${summary}\n[END SUMMARY]\n\nThe above is a summary of earlier conversation. Continue from here:`,
      _compacted: true,
    },
    ...recentMessages,
  ]
  
  return { messages: compacted, compacted: true, summary }
}

/**
 * Auto-compact if needed
 */
export async function autoCompact(messages, provider, opts = {}) {
  const { contextLimit = CONTEXT_LIMIT } = opts
  
  // First try pruning tool outputs
  if (isOverflow(messages, contextLimit)) {
    const pruned = pruneToolOutputs(messages)
    messages = pruned.messages
    
    // If still overflowing, compact conversation
    if (isOverflow(messages, contextLimit)) {
      const compacted = await compactConversation(messages, provider, opts)
      return compacted
    }
    
    return { messages, compacted: false, prunedTokens: pruned.prunedTokens }
  }
  
  return { messages, compacted: false }
}

/**
 * Get compaction stats
 */
export function getCompactionStats(messages) {
  const tokens = calculateTotalTokens(messages)
  const prunedCount = messages.filter(m => m._pruned).length
  const compactedCount = messages.filter(m => m._compacted).length
  
  return {
    totalTokens: tokens,
    contextLimit: CONTEXT_LIMIT,
    usagePercent: Math.round((tokens / CONTEXT_LIMIT) * 100),
    prunedMessages: prunedCount,
    hasCompaction: compactedCount > 0,
    needsCompaction: isOverflow(messages),
  }
}

/**
 * Create compaction request message
 */
export function createCompactionPrompt() {
  return {
    role: "user",
    content: `Provide a detailed prompt for continuing our conversation. Focus on:
- What we did
- What we're currently doing
- Which files we're working on
- What to do next

This summary will be used to continue in a new session without access to this conversation.`,
    _synthetic: true,
  }
}

export default {
  isOverflow,
  pruneToolOutputs,
  compactConversation,
  autoCompact,
  getCompactionStats,
  createCompactionPrompt,
  CONTEXT_LIMIT,
  OUTPUT_RESERVE,
}
