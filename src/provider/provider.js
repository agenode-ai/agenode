import { getActiveProvider as getConfiguredProvider, listConfiguredProviders } from "../config/config.js"

const DEFAULT_PROVIDERS = {
  openai: {
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    envKey: "OPENAI_API_KEY",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "o1", "o1-mini", "o3-mini"],
  },
  google: {
    name: "Google",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    envKey: "GOOGLE_API_KEY",
    models: ["gemini-2.0-flash", "gemini-2.5-pro", "gemini-2.5-flash", "gemini-1.5-pro"],
  },
}

export async function streamOpenAI(apiKey, model, messages, tools, signal, baseUrl = "https://api.openai.com/v1") {
  const body = {
    model,
    messages,
    stream: true,
    stream_options: { include_usage: true },
  }
  
  if (tools && tools.length > 0) {
    body.tools = tools
  }

  const headers = {
    "Content-Type": "application/json",
  }
  
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
  })

  if (!response.ok) {
    const error = await response.text()
    throw new Error(`OpenAI API error: ${response.status} - ${error}`)
  }

  return response.body
}

export async function streamGoogle(apiKey, model, messages, tools, signal, baseUrl = "https://generativelanguage.googleapis.com/v1beta") {
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: typeof m.content === "string" ? m.content : JSON.stringify(m.content) }],
    }))

  const systemInstruction = messages.find((m) => m.role === "system")

  const body = {
    contents,
    generationConfig: { temperature: 0.7 },
  }

  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction.content }] }
  }

  if (tools && tools.length > 0) {
    body.tools = [{
      functionDeclarations: tools.map((t) => ({
        name: t.function.name,
        description: t.function.description,
        parameters: t.function.parameters,
      })),
    }]
  }

  let url = `${baseUrl}/models/${model}:streamGenerateContent?alt=sse`
  if (apiKey) {
    url += `&key=${apiKey}`
  }

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  })

  if (!response.ok) {
    const error = await response.text()
    throw new Error(`Google API error: ${response.status} - ${error}`)
  }

  return response.body
}

export async function* parseOpenAIStream(stream) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop() || ""

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue
        const data = line.slice(6).trim()
        if (data === "[DONE]") return

        try {
          const json = JSON.parse(data)
          
          if (json.usage) {
            yield {
              type: "usage",
              promptTokens: json.usage.prompt_tokens || 0,
              completionTokens: json.usage.completion_tokens || 0,
              totalTokens: json.usage.total_tokens || 0,
            }
          }
          
          const delta = json.choices?.[0]?.delta
          if (!delta) continue

          if (delta.content) {
            yield { type: "text", content: delta.content }
          }

          if (delta.tool_calls) {
            for (const tc of delta.tool_calls) {
              yield {
                type: "tool_call",
                index: tc.index,
                id: tc.id,
                name: tc.function?.name,
                arguments: tc.function?.arguments,
              }
            }
          }
        } catch {}
      }
    }
  } finally {
    reader.releaseLock()
  }
}

export async function* parseGoogleStream(stream) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop() || ""

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue
        const data = line.slice(6).trim()
        if (!data) continue

        try {
          const json = JSON.parse(data)
          
          if (json.usageMetadata) {
            yield {
              type: "usage",
              promptTokens: json.usageMetadata.promptTokenCount || 0,
              completionTokens: json.usageMetadata.candidatesTokenCount || 0,
              totalTokens: json.usageMetadata.totalTokenCount || 0,
            }
          }
          
          const parts = json.candidates?.[0]?.content?.parts || []

          for (const part of parts) {
            if (part.text) {
              yield { type: "text", content: part.text }
            }
            if (part.functionCall) {
              yield {
                type: "tool_call",
                id: `call_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                name: part.functionCall.name,
                arguments: JSON.stringify(part.functionCall.args || {}),
              }
            }
          }
        } catch {}
      }
    }
  } finally {
    reader.releaseLock()
  }
}

export function getProvider(providerID) {
  const configured = listConfiguredProviders()
  const found = configured.find(p => p.id === providerID)
  if (found) return found
  return DEFAULT_PROVIDERS[providerID]
}

export function getApiKey(providerID) {
  const configured = listConfiguredProviders()
  const found = configured.find(p => p.id === providerID)
  
  if (found && found.token) {
    return found.token
  }
  
  const provider = DEFAULT_PROVIDERS[providerID]
  if (provider) {
    return process.env[provider.envKey]
  }
  
  return null
}

export function getActiveProvider() {
  const configured = getConfiguredProvider()
  if (configured) {
    return {
      id: configured.id,
      name: configured.name,
      type: configured.type,
      baseUrl: configured.baseUrl,
      model: configured.model,
      token: configured.token,
      connected: true,
    }
  }
  
  for (const [id, p] of Object.entries(DEFAULT_PROVIDERS)) {
    if (process.env[p.envKey]) {
      return {
        id,
        ...p,
        type: id,
        model: p.models[0],
        token: process.env[p.envKey],
        connected: true,
      }
    }
  }
  
  return null
}

export function listProviders() {
  const configured = listConfiguredProviders()
  
  if (configured.length > 0) {
    return configured.map(p => ({
      ...p,
      connected: !!(p.token || process.env[`${p.type.toUpperCase()}_API_KEY`]),
    }))
  }
  
  return Object.entries(DEFAULT_PROVIDERS).map(([id, p]) => ({
    id,
    ...p,
    type: id,
    connected: !!process.env[p.envKey],
  }))
}

export { DEFAULT_PROVIDERS as PROVIDERS }
