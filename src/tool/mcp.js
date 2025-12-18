import { spawn } from "child_process"
import { listMcpServers } from "../config/config.js"

const mcpClients = new Map()
let mcpTools = new Map()
let mcpErrors = new Map()
let requestId = 1

class McpClient {
  constructor(name, config) {
    this.name = name
    this.config = config
    this.process = null
    this.pending = new Map()
    this.buffer = ""
    this.tools = []
    this.connected = false
    this.stderr = ""
  }

  async connect() {
    return new Promise((resolve, reject) => {
      const env = { ...process.env, ...this.config.env }
      
      this.process = spawn(this.config.command, this.config.args || [], {
        stdio: ["pipe", "pipe", "pipe"],
        env,
      })

      this.process.stdout.on("data", (data) => {
        this.buffer += data.toString()
        this.processBuffer()
      })

      this.process.stderr.on("data", (data) => {
        this.stderr += data.toString()
      })

      this.process.on("error", (err) => {
        this.connected = false
        reject(err)
      })

      this.process.on("exit", () => {
        this.connected = false
      })

      // Wait for process to be ready, then initialize
      setTimeout(async () => {
        try {
          await this.initialize()
          await this.listTools()
          this.connected = true
          resolve()
        } catch (err) {
          this.disconnect()
          reject(err)
        }
      }, 500)
    })
  }

  processBuffer() {
    const lines = this.buffer.split("\n")
    this.buffer = lines.pop() || ""

    for (const line of lines) {
      if (!line.trim()) continue
      try {
        const msg = JSON.parse(line)
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id)
          this.pending.delete(msg.id)
          if (msg.error) {
            reject(new Error(msg.error.message || "MCP error"))
          } else {
            resolve(msg.result)
          }
        }
      } catch {}
    }
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = requestId++
      const msg = {
        jsonrpc: "2.0",
        id,
        method,
        params,
      }

      this.pending.set(id, { resolve, reject })
      this.process.stdin.write(JSON.stringify(msg) + "\n")

      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id)
          reject(new Error("MCP request timeout"))
        }
      }, 60000)
    })
  }

  async initialize() {
    return this.send("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "agenode", version: "1.0.0" },
    })
  }

  async listTools() {
    const result = await this.send("tools/list", {})
    this.tools = result.tools || []
    return this.tools
  }

  async callTool(name, args) {
    const result = await this.send("tools/call", {
      name,
      arguments: args,
    })
    return result
  }

  disconnect() {
    if (this.process) {
      this.process.kill()
      this.process = null
    }
    this.connected = false
  }
}

export async function initMcpClients() {
  const servers = listMcpServers()
  mcpTools.clear()
  mcpErrors.clear()

  for (const [name, config] of Object.entries(servers)) {
    let client = null
    try {
      console.log(`\x1b[38;2;86;95;137m  MCP: Starting ${name} → ${config.command} ${(config.args || []).join(" ")}\x1b[0m`)
      client = new McpClient(name, config)
      await client.connect()
      mcpClients.set(name, client)

      // Register tools with server prefix
      for (const tool of client.tools) {
        const toolId = `${name}_${tool.name}`
        mcpTools.set(toolId, {
          server: name,
          tool: tool.name,
          schema: tool,
          client,
        })
      }
    } catch (err) {
      let errorMsg = err.message
      if (client?.stderr) {
        errorMsg += ` | stderr: ${client.stderr.slice(0, 200)}`
      }
      mcpErrors.set(name, errorMsg)
    }
  }

  return mcpClients.size
}

function cleanSchema(schema) {
  if (!schema || typeof schema !== "object") {
    return { type: "object", properties: {} }
  }
  
  const cleaned = { ...schema }
  delete cleaned.$schema
  delete cleaned.$id
  delete cleaned.$ref
  
  if (cleaned.properties) {
    const cleanedProps = {}
    for (const [key, value] of Object.entries(cleaned.properties)) {
      if (typeof value === "object") {
        const propCopy = { ...value }
        delete propCopy.$schema
        delete propCopy.$id
        delete propCopy.$ref
        cleanedProps[key] = propCopy
      } else {
        cleanedProps[key] = value
      }
    }
    cleaned.properties = cleanedProps
  }
  
  return cleaned
}

export function getMcpTools() {
  const tools = []

  for (const [toolId, info] of mcpTools) {
    tools.push({
      type: "function",
      function: {
        name: toolId,
        description: `[MCP:${info.server}] ${info.schema.description || info.tool}`,
        parameters: cleanSchema(info.schema.inputSchema),
      },
    })
  }

  return tools
}

export async function executeMcpTool(toolId, args) {
  const info = mcpTools.get(toolId)
  if (!info) {
    return { output: `Unknown MCP tool: ${toolId}` }
  }

  if (!info.client.connected) {
    try {
      await info.client.connect()
    } catch (err) {
      return { output: `MCP server not connected: ${err.message}` }
    }
  }

  try {
    const result = await info.client.callTool(info.tool, args)
    
    if (result.content) {
      const textContent = result.content
        .filter(c => c.type === "text")
        .map(c => c.text)
        .join("\n")
      return { output: textContent || JSON.stringify(result.content) }
    }
    
    return { output: JSON.stringify(result) }
  } catch (err) {
    return { output: `MCP tool error: ${err.message}` }
  }
}

export function isMcpTool(name) {
  return mcpTools.has(name)
}

export function disconnectAllMcp() {
  for (const client of mcpClients.values()) {
    client.disconnect()
  }
  mcpClients.clear()
  mcpTools.clear()
}

export function getMcpStatus() {
  const servers = listMcpServers()
  const status = {}
  
  for (const name of Object.keys(servers)) {
    const client = mcpClients.get(name)
    const error = mcpErrors.get(name)
    
    if (client) {
      status[name] = {
        connected: client.connected,
        tools: client.tools.length,
        error: null,
      }
    } else {
      status[name] = {
        connected: false,
        tools: 0,
        error: error || "Not initialized",
      }
    }
  }
  
  return status
}
