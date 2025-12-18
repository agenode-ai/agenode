import { spawn } from "child_process"
import * as fs from "fs"
import * as path from "path"
import { markRead, recordChange, withLock } from "../file/tracking.js"
import { isDangerousCommand, getDangerReason, check as checkPermission } from "../permission/permission.js"
import { getMcpTools, executeMcpTool, isMcpTool } from "./mcp.js"

const CWD = process.cwd()

// Simple in-memory todo storage per session
const todoStore = new Map()

// Permission request handler (set by UI)
let permissionHandler = null

export function setPermissionHandler(handler) {
  permissionHandler = handler
}

export const tools = {
  bash: {
    name: "bash",
    description: `Execute a shell command. Working directory: ${CWD}`,
    parameters: {
      type: "object",
      properties: {
        command: { type: "string", description: "The command to execute" },
        workdir: { type: "string", description: "Working directory (optional)" },
      },
      required: ["command"],
    },
    async execute({ command, workdir }, ctx) {
      const cwd = workdir || CWD
      const sessionID = ctx?.sessionID || "default"
      
      // Check for dangerous commands
      const isDangerous = isDangerousCommand(command)
      
      if (isDangerous) {
        const dangerReason = getDangerReason(command)
        const permissionMode = checkPermission("bash_dangerous", sessionID, command)
        
        if (permissionMode === "deny") {
          return { output: `Command blocked: ${dangerReason}`, exitCode: 1, blocked: true }
        }
        
        if (permissionMode === "ask" && permissionHandler) {
          const allowed = await permissionHandler({
            type: "bash_dangerous",
            command,
            reason: dangerReason,
            sessionID,
          })
          
          if (!allowed) {
            return { output: `Command cancelled by user: ${dangerReason}`, exitCode: 1, blocked: true }
          }
        }
      }
      
      return new Promise((resolve) => {
        const proc = spawn(command, {
          shell: true,
          cwd,
          stdio: ["ignore", "pipe", "pipe"],
        })

        let output = ""
        proc.stdout?.on("data", (chunk) => (output += chunk.toString()))
        proc.stderr?.on("data", (chunk) => (output += chunk.toString()))

        proc.once("exit", (code) => {
          resolve({ output: output || "(no output)", exitCode: code })
        })

        proc.once("error", (err) => {
          resolve({ output: err.message, exitCode: 1 })
        })

        setTimeout(() => {
          proc.kill()
          resolve({ output: output + "\n(timeout)", exitCode: 124 })
        }, 120000)
      })
    },
  },

  read: {
    name: "read",
    description: "Read the contents of a file",
    parameters: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Path to the file" },
        offset: { type: "number", description: "Line to start from (0-based)" },
        limit: { type: "number", description: "Number of lines to read" },
      },
      required: ["filePath"],
    },
    async execute({ filePath, offset = 0, limit = 500 }, ctx) {
      const fullPath = path.isAbsolute(filePath) ? filePath : path.join(CWD, filePath)
      const sessionID = ctx?.sessionID || "default"
      
      if (!fs.existsSync(fullPath)) {
        return { output: `File not found: ${fullPath}` }
      }

      const stat = fs.statSync(fullPath)
      if (stat.isDirectory()) {
        const entries = fs.readdirSync(fullPath)
        return { output: entries.map(e => {
          const s = fs.statSync(path.join(fullPath, e))
          return s.isDirectory() ? e + "/" : e
        }).join("\n") }
      }

      const content = fs.readFileSync(fullPath, "utf-8")
      const lines = content.split("\n")
      const slice = lines.slice(offset, offset + limit)
      const numbered = slice.map((line, i) => `${String(i + offset + 1).padStart(5, "0")}| ${line}`)
      
      // Track file read
      markRead(sessionID, fullPath)
      
      let output = numbered.join("\n")
      if (lines.length > offset + limit) {
        output += `\n\n(${lines.length - offset - limit} more lines...)`
      }
      
      return { output }
    },
  },

  write: {
    name: "write",
    description: "Write content to a file (creates or overwrites)",
    parameters: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Path to the file" },
        content: { type: "string", description: "Content to write" },
      },
      required: ["filePath", "content"],
    },
    async execute({ filePath, content }, ctx) {
      const fullPath = path.isAbsolute(filePath) ? filePath : path.join(CWD, filePath)
      const sessionID = ctx?.sessionID || "default"
      const dir = path.dirname(fullPath)
      
      return withLock(fullPath, async () => {
        // Get old content for tracking
        const oldContent = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, "utf-8") : null
        
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true })
        }
        
        fs.writeFileSync(fullPath, content)
        
        // Track the change
        recordChange(sessionID, fullPath, oldContent, content)
        
        return { output: `File written: ${fullPath}` }
      })
    },
  },

  edit: {
    name: "edit",
    description: "Edit a file by replacing oldString with newString",
    parameters: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Path to the file" },
        oldString: { type: "string", description: "Text to find" },
        newString: { type: "string", description: "Text to replace with" },
        replaceAll: { type: "boolean", description: "Replace all occurrences (default false)" },
      },
      required: ["filePath", "oldString", "newString"],
    },
    async execute({ filePath, oldString, newString, replaceAll = false }, ctx) {
      const fullPath = path.isAbsolute(filePath) ? filePath : path.join(CWD, filePath)
      const sessionID = ctx?.sessionID || "default"
      
      return withLock(fullPath, async () => {
        if (!fs.existsSync(fullPath)) {
          if (oldString === "") {
            fs.writeFileSync(fullPath, newString)
            recordChange(sessionID, fullPath, null, newString)
            return { output: `File created: ${fullPath}` }
          }
          return { output: `File not found: ${fullPath}` }
        }

        const oldContent = fs.readFileSync(fullPath, "utf-8")
        let content = oldContent
        
        if (!content.includes(oldString)) {
          const trimmed = oldString.trim()
          const lines = content.split("\n")
          let found = false
          
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].trim() === trimmed.split("\n")[0]?.trim()) {
              const searchLines = trimmed.split("\n")
              let match = true
              for (let j = 0; j < searchLines.length && i + j < lines.length; j++) {
                if (lines[i + j].trim() !== searchLines[j].trim()) {
                  match = false
                  break
                }
              }
              if (match) {
                const original = lines.slice(i, i + searchLines.length).join("\n")
                content = content.replace(original, newString)
                found = true
                break
              }
            }
          }
          
          if (!found) {
            return { output: `oldString not found in file` }
          }
        } else {
          if (replaceAll) {
            content = content.replaceAll(oldString, newString)
          } else {
            content = content.replace(oldString, newString)
          }
        }
        
        fs.writeFileSync(fullPath, content)
        recordChange(sessionID, fullPath, oldContent, content)
        return { output: `File edited: ${fullPath}` }
      })
    },
  },

  multiedit: {
    name: "multiedit",
    description: "Apply multiple edits to a single file sequentially",
    parameters: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Path to the file to modify" },
        edits: {
          type: "array",
          items: {
            type: "object",
            properties: {
              oldString: { type: "string", description: "Text to find" },
              newString: { type: "string", description: "Text to replace with" },
              replaceAll: { type: "boolean", description: "Replace all occurrences (default false)" },
            },
            required: ["oldString", "newString"],
          },
          description: "Array of edit operations to perform sequentially",
        },
      },
      required: ["filePath", "edits"],
    },
    async execute({ filePath, edits }) {
      const fullPath = path.isAbsolute(filePath) ? filePath : path.join(CWD, filePath)
      
      if (!fs.existsSync(fullPath)) {
        return { output: `File not found: ${fullPath}` }
      }

      let content = fs.readFileSync(fullPath, "utf-8")
      let appliedCount = 0

      for (const edit of edits) {
        if (content.includes(edit.oldString)) {
          if (edit.replaceAll) {
            content = content.replaceAll(edit.oldString, edit.newString)
          } else {
            content = content.replace(edit.oldString, edit.newString)
          }
          appliedCount++
        }
      }

      fs.writeFileSync(fullPath, content)
      return { output: `Applied ${appliedCount}/${edits.length} edits to: ${fullPath}` }
    },
  },

  patch: {
    name: "patch",
    description: "Apply a unified diff patch to modify files",
    parameters: {
      type: "object",
      properties: {
        patchText: { type: "string", description: "The unified diff patch text" },
      },
      required: ["patchText"],
    },
    async execute({ patchText }) {
      const lines = patchText.split("\n")
      let currentFile = null
      let hunks = []
      let currentHunk = null

      for (const line of lines) {
        if (line.startsWith("--- ") || line.startsWith("+++ ")) {
          const filePath = line.slice(4).replace(/^[ab]\//, "").split("\t")[0]
          if (line.startsWith("+++ ") && filePath !== "/dev/null") {
            currentFile = filePath
          }
        } else if (line.startsWith("@@ ")) {
          if (currentHunk && currentFile) {
            hunks.push({ file: currentFile, ...currentHunk })
          }
          const match = line.match(/@@ -(\d+),?\d* \+(\d+),?\d* @@/)
          if (match) {
            currentHunk = { startLine: parseInt(match[2]), lines: [] }
          }
        } else if (currentHunk) {
          currentHunk.lines.push(line)
        }
      }
      if (currentHunk && currentFile) {
        hunks.push({ file: currentFile, ...currentHunk })
      }

      const fileChanges = new Map()
      for (const hunk of hunks) {
        const fullPath = path.isAbsolute(hunk.file) ? hunk.file : path.join(CWD, hunk.file)
        
        if (!fileChanges.has(fullPath)) {
          let content = ""
          if (fs.existsSync(fullPath)) {
            content = fs.readFileSync(fullPath, "utf-8")
          }
          fileChanges.set(fullPath, content.split("\n"))
        }

        const fileLines = fileChanges.get(fullPath)
        let lineOffset = 0
        let insertIdx = hunk.startLine - 1

        for (const line of hunk.lines) {
          if (line.startsWith("-")) {
            fileLines.splice(insertIdx + lineOffset, 1)
            lineOffset--
          } else if (line.startsWith("+")) {
            fileLines.splice(insertIdx + lineOffset + 1, 0, line.slice(1))
            lineOffset++
            insertIdx++
          } else if (line.startsWith(" ")) {
            insertIdx++
          }
        }
      }

      let changedFiles = 0
      for (const [filePath, fileLines] of fileChanges) {
        const dir = path.dirname(filePath)
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true })
        }
        fs.writeFileSync(filePath, fileLines.join("\n"))
        changedFiles++
      }

      return { output: `Patch applied to ${changedFiles} file(s)` }
    },
  },

  glob: {
    name: "glob",
    description: "Find files matching a pattern",
    parameters: {
      type: "object",
      properties: {
        pattern: { type: "string", description: "Glob pattern (e.g. **/*.js)" },
        path: { type: "string", description: "Directory to search in" },
      },
      required: ["pattern"],
    },
    async execute({ pattern, path: searchPath }) {
      const dir = searchPath || CWD
      const results = []
      
      function matchGlob(filepath, pat) {
        const regex = pat
          .replace(/\*\*/g, "<<<DOUBLESTAR>>>")
          .replace(/\*/g, "[^/]*")
          .replace(/<<<DOUBLESTAR>>>/g, ".*")
          .replace(/\?/g, ".")
        return new RegExp(`^${regex}$`).test(filepath)
      }
      
      function walk(currentDir, base = "") {
        if (results.length >= 100) return
        
        try {
          const entries = fs.readdirSync(currentDir)
          for (const entry of entries) {
            if (results.length >= 100) break
            if (entry.startsWith(".")) continue
            
            const fullPath = path.join(currentDir, entry)
            const relativePath = base ? `${base}/${entry}` : entry
            
            try {
              const stat = fs.statSync(fullPath)
              if (stat.isDirectory()) {
                if (matchGlob(relativePath, pattern) || matchGlob(relativePath + "/", pattern)) {
                  results.push(fullPath)
                }
                walk(fullPath, relativePath)
              } else if (matchGlob(relativePath, pattern)) {
                results.push(fullPath)
              }
            } catch {}
          }
        } catch {}
      }
      
      walk(dir)
      return { output: results.length > 0 ? results.join("\n") : "No files found" }
    },
  },

  grep: {
    name: "grep",
    description: "Search for a pattern in files",
    parameters: {
      type: "object",
      properties: {
        pattern: { type: "string", description: "Regex pattern to search" },
        path: { type: "string", description: "Directory or file to search" },
        include: { type: "string", description: "File pattern to include" },
      },
      required: ["pattern"],
    },
    async execute({ pattern, path: searchPath, include }) {
      const dir = searchPath || CWD
      const regex = new RegExp(pattern, "gi")
      const matches = []
      
      function searchFile(filePath) {
        if (matches.length >= 100) return
        
        try {
          const content = fs.readFileSync(filePath, "utf-8")
          const lines = content.split("\n")
          
          for (let i = 0; i < lines.length; i++) {
            if (regex.test(lines[i])) {
              matches.push({ file: filePath, line: i + 1, text: lines[i].slice(0, 200) })
              if (matches.length >= 100) return
            }
            regex.lastIndex = 0
          }
        } catch {}
      }
      
      function walk(currentDir) {
        if (matches.length >= 100) return
        
        try {
          const entries = fs.readdirSync(currentDir)
          for (const entry of entries) {
            if (matches.length >= 100) break
            if (entry.startsWith(".") || entry === "node_modules") continue
            
            const fullPath = path.join(currentDir, entry)
            
            try {
              const stat = fs.statSync(fullPath)
              if (stat.isDirectory()) {
                walk(fullPath)
              } else {
                if (include) {
                  const ext = path.extname(entry)
                  if (!include.includes(ext) && !include.includes("*")) continue
                }
                searchFile(fullPath)
              }
            } catch {}
          }
        } catch {}
      }
      
      const stat = fs.statSync(dir)
      if (stat.isFile()) {
        searchFile(dir)
      } else {
        walk(dir)
      }
      
      if (matches.length === 0) {
        return { output: "No matches found" }
      }
      
      let output = `Found ${matches.length} matches:\n\n`
      let currentFile = ""
      for (const m of matches) {
        if (currentFile !== m.file) {
          currentFile = m.file
          output += `${m.file}:\n`
        }
        output += `  Line ${m.line}: ${m.text}\n`
      }
      
      return { output }
    },
  },

  ls: {
    name: "ls",
    description: "List directory contents",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Directory path" },
      },
      required: [],
    },
    async execute({ path: dirPath }) {
      const fullPath = dirPath 
        ? (path.isAbsolute(dirPath) ? dirPath : path.join(CWD, dirPath))
        : CWD
      
      if (!fs.existsSync(fullPath)) {
        return { output: `Directory not found: ${fullPath}` }
      }
      
      const entries = fs.readdirSync(fullPath)
      const result = entries.map(entry => {
        const stat = fs.statSync(path.join(fullPath, entry))
        return stat.isDirectory() ? entry + "/" : entry
      })
      
      return { output: result.join("\n") || "(empty directory)" }
    },
  },

  todoread: {
    name: "todoread",
    description: "Read the current todo list",
    parameters: {
      type: "object",
      properties: {},
      required: [],
    },
    async execute(_, ctx) {
      const sessionID = ctx?.sessionID || "default"
      const todos = todoStore.get(sessionID) || []
      return { 
        output: todos.length > 0 
          ? JSON.stringify(todos, null, 2) 
          : "No todos" 
      }
    },
  },

  todowrite: {
    name: "todowrite",
    description: "Update the todo list",
    parameters: {
      type: "object",
      properties: {
        todos: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: "Unique ID for the todo" },
              content: { type: "string", description: "Todo content" },
              status: { type: "string", enum: ["todo", "in-progress", "completed"], description: "Todo status" },
            },
            required: ["id", "content", "status"],
          },
          description: "The updated todo list",
        },
      },
      required: ["todos"],
    },
    async execute({ todos }, ctx) {
      const sessionID = ctx?.sessionID || "default"
      todoStore.set(sessionID, todos)
      const pending = todos.filter(t => t.status !== "completed").length
      return { output: `${pending} todos remaining\n${JSON.stringify(todos, null, 2)}` }
    },
  },

  webfetch: {
    name: "webfetch",
    description: "Fetch content from a URL and return as text or markdown",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "The URL to fetch" },
        format: { type: "string", enum: ["text", "markdown", "html"], description: "Output format (default: markdown)" },
        timeout: { type: "number", description: "Timeout in seconds (default: 30)" },
      },
      required: ["url"],
    },
    async execute({ url, format = "markdown", timeout = 30 }) {
      if (!url.startsWith("http://") && !url.startsWith("https://")) {
        return { output: "Error: URL must start with http:// or https://" }
      }

      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), timeout * 1000)

      try {
        const response = await fetch(url, {
          signal: controller.signal,
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          },
        })

        clearTimeout(timeoutId)

        if (!response.ok) {
          return { output: `Error: HTTP ${response.status}` }
        }

        let content = await response.text()

        if (format === "text" || format === "markdown") {
          // Simple HTML to text conversion
          content = content
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/g, " ")
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&quot;/g, '"')
            .replace(/\s+/g, " ")
            .trim()
        }

        // Limit output size
        if (content.length > 50000) {
          content = content.slice(0, 50000) + "\n\n(truncated...)"
        }

        return { output: content }
      } catch (err) {
        clearTimeout(timeoutId)
        return { output: `Error: ${err.message}` }
      }
    },
  },

  websearch: {
    name: "websearch",
    description: "Search the web using DuckDuckGo (free, no API key)",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
        numResults: { type: "number", description: "Number of results (default: 8)" },
      },
      required: ["query"],
    },
    async execute({ query, numResults = 8 }) {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 15000)

      try {
        // DuckDuckGo HTML search
        const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`
        
        const response = await fetch(searchUrl, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          },
          signal: controller.signal,
        })

        clearTimeout(timeoutId)

        if (!response.ok) {
          return { output: `Search error: HTTP ${response.status}` }
        }

        const html = await response.text()
        
        // Parse results from HTML
        const results = []
        
        // Match result blocks
        const resultBlockRegex = /<div class="result[^"]*"[^>]*>[\s\S]*?<\/div>\s*<\/div>/g
        const titleRegex = /class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/
        const snippetRegex = /class="result__snippet"[^>]*>([\s\S]*?)<\/a>/
        
        let blockMatch
        while ((blockMatch = resultBlockRegex.exec(html)) !== null && results.length < numResults) {
          const block = blockMatch[0]
          const titleMatch = titleRegex.exec(block)
          
          if (titleMatch) {
            let url = titleMatch[1]
            // Extract actual URL from DuckDuckGo redirect
            const uddgMatch = url.match(/uddg=([^&]+)/)
            if (uddgMatch) {
              url = decodeURIComponent(uddgMatch[1])
            }
            
            const title = titleMatch[2]
              .replace(/<[^>]+>/g, "")
              .replace(/&amp;/g, "&")
              .replace(/&lt;/g, "<")
              .replace(/&gt;/g, ">")
              .trim()
            
            const snippetMatch = snippetRegex.exec(block)
            const snippet = snippetMatch ? snippetMatch[1]
              .replace(/<[^>]+>/g, "")
              .replace(/&amp;/g, "&")
              .replace(/&lt;/g, "<")
              .replace(/&gt;/g, ">")
              .replace(/\s+/g, " ")
              .trim() : ""
            
            if (title && url) {
              results.push({ title, url, snippet })
            }
          }
        }

        if (results.length === 0) {
          return { output: "No search results found" }
        }

        let output = `Found ${results.length} results:\n\n`
        for (const r of results) {
          output += `• ${r.title}\n  ${r.url}\n`
          if (r.snippet) output += `  ${r.snippet}\n`
          output += "\n"
        }

        return { output }
      } catch (err) {
        clearTimeout(timeoutId)
        return { output: `Search error: ${err.message}` }
      }
    },
  },

  batch: {
    name: "batch",
    description: "Execute multiple tool calls in parallel (max 10). Cannot call: batch, edit",
    parameters: {
      type: "object",
      properties: {
        tool_calls: {
          type: "array",
          items: {
            type: "object",
            properties: {
              tool: { type: "string", description: "Tool name to execute" },
              parameters: { type: "object", description: "Parameters for the tool" },
            },
            required: ["tool", "parameters"],
          },
          description: "Array of tool calls to execute in parallel",
        },
      },
      required: ["tool_calls"],
    },
    async execute({ tool_calls }, ctx) {
      const disallowed = new Set(["batch", "edit"])
      const callsToRun = tool_calls.slice(0, 10)

      const results = await Promise.all(
        callsToRun.map(async (call) => {
          if (disallowed.has(call.tool)) {
            return { tool: call.tool, success: false, error: `Tool '${call.tool}' not allowed in batch` }
          }

          const tool = tools[call.tool]
          if (!tool) {
            return { tool: call.tool, success: false, error: `Unknown tool: ${call.tool}` }
          }

          try {
            const result = await tool.execute(call.parameters, ctx)
            return { tool: call.tool, success: true, result }
          } catch (err) {
            return { tool: call.tool, success: false, error: err.message }
          }
        })
      )

      const successful = results.filter(r => r.success).length
      const failed = results.length - successful

      let output = `Batch: ${successful}/${results.length} successful\n\n`
      for (const r of results) {
        if (r.success) {
          output += `✓ ${r.tool}: ${r.result.output?.slice(0, 200) || "done"}\n`
        } else {
          output += `✗ ${r.tool}: ${r.error}\n`
        }
      }

      return { output }
    },
  },
}

export function getToolsForProvider(providerID) {
  const toolList = Object.values(tools)
  
  const builtinTools = toolList.map(t => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }))
  
  const mcpToolList = getMcpTools()
  
  return [...builtinTools, ...mcpToolList]
}

export async function executeTool(name, args, ctx = {}) {
  // Check if it's an MCP tool
  if (isMcpTool(name)) {
    return await executeMcpTool(name, args)
  }
  
  const tool = tools[name]
  if (!tool) {
    return { output: `Unknown tool: ${name}` }
  }
  
  try {
    return await tool.execute(args, ctx)
  } catch (err) {
    return { output: `Tool error: ${err.message}` }
  }
}
