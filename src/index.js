import { Screen } from "./ui/Screen.js"
import { getTerminalSize } from "./ui/tui.js"
import { runAgent, createSession } from "./agent/agent.js"
import { getActiveProvider } from "./provider/provider.js"
import { parseArgs, showVersion, showHelp, runUpdate, runThreadCommand } from "./cli/cli.js"
import { isFirstRun } from "./config/config.js"
import { showFirstRun, showConfigMenu } from "./ui/ConfigScreen.js"
import { createThread, saveThread, threadToSession, sessionToThread, listThreads, getThreadSummary } from "./thread/thread.js"
import { clearSession as clearFileTracking } from "./file/tracking.js"
import { getConfig as getPermissionConfig, configure as configurePermission, setAllPermissions, resetPermissions } from "./permission/permission.js"
import { setPermissionHandler } from "./tool/tools.js"
import { initMcpClients, disconnectAllMcp, getMcpStatus } from "./tool/mcp.js"
import { ui } from './ui/App.js';

async function runTUI(existingThread = null) {
  if (isFirstRun()) {
    const provider = await showFirstRun()
    if (!provider) {
      console.log("Setup cancelled. Run 'agenode' again to configure.")
      process.exit(0)
    }
  }

  const active = getActiveProvider()

  if (!active) {
    console.error("No provider configured. Run 'agenode' to set up a provider.")
    process.exit(1)
  }

  const screen = new Screen()
  
  let thread
  let session
  
  if (existingThread) {
    thread = existingThread
    session = threadToSession(thread)
    for (const msg of thread.messages || []) {
      screen.messages.push({ role: msg.role, content: msg.content, timestamp: Date.now() })
    }
    if (thread.usage) {
      screen.usage = { ...thread.usage }
    }
  } else {
    thread = createThread(active.name || active.id, active.model)
    session = createSession()
  }
  
  let abortController = null

  // Set up permission handler for dangerous commands
  setPermissionHandler(async (info) => {
    return new Promise((resolve) => {
      screen.showPermissionPrompt({
        type: info.type,
        command: info.command,
        reason: info.reason,
        onAllow: () => resolve(true),
        onDeny: () => resolve(false),
      })
    })
  })

  screen.init()
  screen.setProvider(active.name || active.id, active.model)
  
  if (existingThread) {
    screen.setStatus(`thread: ${thread.id}`)
    setTimeout(() => screen.setStatus("ready"), 2000)
  } else {
    screen.addMessage("centered", ui.logo(), { title: true })
  }

  const exitAndSave = () => {
    screen.destroy()
    
    const bar = "\x1b[38;2;59;66;97m│\x1b[0m"
    const dim = "\x1b[38;2;86;95;137m"
    const primary = "\x1b[38;2;250;178;131m"
    const secondary = "\x1b[38;2;122;162;247m"
    const success = "\x1b[38;2;158;206;106m"
    const error = "\x1b[38;2;247;118;142m"
    const reset = "\x1b[0m"
    const bold = "\x1b[1m"
    
    console.log("")
    
    if (session.getMessages().length > 0) {
      sessionToThread(session, thread)
      saveThread(thread, thread.id)
      
      const summary = getThreadSummary(thread)
      
      console.log(`  ${bar} ${primary}◆${reset} ${bold}Thread saved${reset}`)
      console.log(`  ${bar}`)
      
      // Title
      if (summary.title) {
        console.log(`  ${bar}   ${dim}Title:${reset} ${summary.title}`)
      }
      
      // Stats line
      console.log(`  ${bar}   ${dim}ID:${reset} ${summary.id}  ${dim}Messages:${reset} ${summary.messages}  ${dim}Tokens:${reset} ${summary.tokens}`)
      
      // File changes if any
      if (summary.files > 0) {
        const adds = summary.additions > 0 ? `${success}+${summary.additions}${reset}` : ""
        const dels = summary.deletions > 0 ? `${error}-${summary.deletions}${reset}` : ""
        const changes = [adds, dels].filter(Boolean).join(" ")
        console.log(`  ${bar}   ${dim}Files:${reset} ${summary.files} ${changes}`)
      }
      
      console.log(`  ${bar}`)
      console.log(`  ${bar}   ${secondary}agenode thread continue ${thread.id}${reset}`)
      
      // Clean up file tracking for this session
      clearFileTracking(thread.id)
    } else {
      console.log(`  ${bar} ${primary}◆${reset} ${bold}Goodbye!${reset}`)
    }
    
    console.log("")
    
    process.exit(0)
  }

  screen.onCancel = () => {
    if (abortController) {
      abortController.abort()
      abortController = null
      screen.endStreaming()
      screen.setStatus("cancelled")
      setTimeout(() => screen.setStatus("ready"), 1500)
    }
  }

  screen.onExit = () => {
    exitAndSave()
  }
  
  screen.onConfig = async () => {
    screen.destroy()
    await showConfigMenu()
      
    const newActive = getActiveProvider()
    if (newActive) {
      screen.setProvider(newActive.name || newActive.id, newActive.model)
    }
    screen.init()
  }
  
  screen.onNewThread = async () => {
    session.clear?.()
    thread = createThread(active.name || active.id, active.model)
    screen.messages = []
    screen.usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 }
    screen.addMessage("centered", ui.logo(), { title: true })
    screen.render()
  }

  screen.onSubmit = async (input) => {
    if (input === "/exit" || input === "/quit" || input === "/q") {
      exitAndSave()
      return
    }

    if (input === "/clear") {
      screen.onNewThread()
      return
    }

    if (input === "/config" || input === "/settings") {
      screen.onConfig()
      return
    }

    if (input === "/threads" || input === "/thread list") {
      const threads = listThreads()
      if (threads.length === 0) {
        screen.addMessage("assistant", "No saved threads.")
      } else {
        const list = threads.slice(0, 10).map(t => 
          `• ${t.id} - ${t.messageCount} msgs - ${t.preview}`
        ).join("\n")
        screen.addMessage("assistant", `Saved threads:\n${list}\n\nUse: agenode thread continue <id>`)
      }
      return
    }

    if (input === "/id" || input === "/thread") {
      screen.addMessage("assistant", `Current thread: ${thread.id}`)
      return
    }

    if (input === "/save") {
      sessionToThread(session, thread)
      saveThread(thread)
      screen.addMessage("assistant", `Thread saved: ${thread.id}`)
      return
    }

    if (input === "/help" || input === "/?") {
      screen.addMessage("assistant", `Commands:
/exit, /quit, /q - Exit and save thread
/clear - Clear chat and start new thread
/save - Save current thread
/id, /thread - Show current thread ID
/threads - List saved threads
/config - Open configuration menu
/permissions - Manage tool permissions
/mcp - Show MCP server status
/help - Show this help`)
      return
    }

    if (input === "/mcp") {
      const status = getMcpStatus()
      const entries = Object.entries(status)
      
      if (entries.length === 0) {
        screen.addMessage("assistant", "No MCP servers configured.\n\nUse /config → MCP Servers to add one.")
        return
      }
      
      const success = "\x1b[38;2;158;206;106m"
      const error = "\x1b[38;2;247;118;142m"
      const dim = "\x1b[38;2;86;95;137m"
      const reset = "\x1b[0m"
      const bold = "\x1b[1m"
      
      let msg = `${bold}MCP Servers:${reset}\n\n`
      
      for (const [name, info] of entries) {
        const statusIcon = info.connected ? `${success}●${reset}` : `${error}○${reset}`
        const statusText = info.connected ? `${success}connected${reset}` : `${error}disconnected${reset}`
        msg += `  ${statusIcon} ${bold}${name}${reset} - ${statusText} (${info.tools} tools)\n`
        if (info.error) {
          msg += `      ${dim}Error: ${info.error}${reset}\n`
        }
      }
      
      screen.addMessage("assistant", msg)
      return
    }

    if (input === "/permissions" || input === "/perms") {
      const perms = getPermissionConfig()
      const modeColors = {
        ask: "\x1b[38;2;224;175;104m",    // warning/yellow
        allow: "\x1b[38;2;158;206;106m",  // success/green
        deny: "\x1b[38;2;247;118;142m",   // error/red
      }
      const reset = "\x1b[0m"
      const bold = "\x1b[1m"
      const dim = "\x1b[38;2;86;95;137m"
      
      let msg = `${bold}Permission Settings:${reset}\n\n`
      
      for (const [tool, mode] of Object.entries(perms)) {
        const color = modeColors[mode] || dim
        const toolName = tool.padEnd(15)
        msg += `  ${toolName} ${color}${mode}${reset}\n`
      }
      
      msg += `\n${dim}Commands:${reset}
  /permissions set <tool> <mode>  - Set permission (ask/allow/deny)
  /permissions allow-all          - Allow all without asking
  /permissions ask-all            - Ask for all permissions
  /permissions reset              - Reset to defaults

${dim}Example: /permissions set bash allow${reset}`
      
      screen.addMessage("assistant", msg)
      return
    }

    if (input.startsWith("/permissions ") || input.startsWith("/perms ")) {
      const parts = input.split(" ").slice(1)
      const subCmd = parts[0]
      
      if (subCmd === "set" && parts.length >= 3) {
        const tool = parts[1]
        const mode = parts[2]
        
        if (!["ask", "allow", "deny"].includes(mode)) {
          screen.addMessage("assistant", `Invalid mode: ${mode}. Use: ask, allow, or deny`)
          return
        }
        
        configurePermission(tool, mode)
        screen.addMessage("assistant", `Permission for '${tool}' set to: ${mode}`)
        return
      }
      
      if (subCmd === "allow-all") {
        setAllPermissions("allow")
        screen.addMessage("assistant", "All permissions set to: allow")
        return
      }
      
      if (subCmd === "ask-all") {
        setAllPermissions("ask")
        screen.addMessage("assistant", "All permissions set to: ask")
        return
      }
      
      if (subCmd === "reset") {
        resetPermissions()
        screen.addMessage("assistant", "Permissions reset to defaults")
        return
      }
      
      screen.addMessage("assistant", "Unknown permission command. Use /permissions for help.")
      return
    }
    
    if (screen.messages[0]?.title) {
      screen.messages = []
      screen.render()
    }
    
    screen.addMessage("user", input)
    session.addUser(input)

    abortController = new AbortController()
    screen.startStreaming()

    try {
      const gen = runAgent({
        provider: active.type || active.id,
        model: active.model,
        messages: session.getMessages(),
        signal: abortController.signal,
        baseUrl: active.baseUrl,
        token: active.token,
      })

      for await (const chunk of gen) {
        if (chunk.type === "text") {
          screen.appendStream(chunk.content)
        } else if (chunk.type === "tool_call") {
          screen.addTool(chunk.name, "running")
        } else if (chunk.type === "tool_result") {
          screen.addTool(chunk.name, "done", chunk.result?.output)
        } else if (chunk.type === "usage") {
          screen.addUsage(chunk)
          session.addUsage(chunk)
        } else if (chunk.type === "done") {
          const fullText = screen.streamingText
          if (fullText) {
            session.addAssistant(fullText)
          }
          screen.endStreaming()
        }
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        screen.endStreaming()
        screen.addMessage("assistant", `Error: ${err.message}`)
      }
    } finally {
      abortController = null
    }
  }
}

async function runHeadless(executeCommand) {
  const active = getActiveProvider()

  if (!active) {
    console.error("No provider configured. Run 'agenode' to set up a provider.")
    process.exit(1)
  }

  const session = createSession()

  ui.userMsg(executeCommand)
  session.addUser(executeCommand)

  const abortController = new AbortController()

  process.on("SIGINT", () => {
    abortController.abort()
    process.exit(0)
  })

  try {
    let hasStarted = false
    let fullText = ""

    const gen = runAgent({
      provider: active.type || active.id,
      model: active.model,
      messages: session.getMessages(),
      signal: abortController.signal,
      baseUrl: active.baseUrl,
      token: active.token,
    })

    for await (const chunk of gen) {
      if (chunk.type === "text") {
        if (!hasStarted) {
          ui.assistantStart()
          hasStarted = true
        }
        ui.assistantChunk(chunk.content)
        fullText += chunk.content
      } else if (chunk.type === "tool_call") {
        if (hasStarted && fullText) {
          ui.assistantEnd()
          hasStarted = false
        }
        ui.toolStart(chunk.name)
      } else if (chunk.type === "tool_result") {
        ui.toolDone(chunk.name, chunk.result?.output)
      } else if (chunk.type === "done") {
        if (hasStarted) {
          ui.assistantEnd()
        }
      }
    }
  } catch (err) {
    if (err.name !== "AbortError") {
      console.error("Error:", err.message)
      process.exit(1)
    }
  }
}

async function main() {
  const args = process.argv.slice(2)
  const cli = parseArgs(args)

  if (cli.showVersion) {
    showVersion()
    process.exit(0)
  }

  if (cli.showHelp) {
    showHelp()
    process.exit(0)
  }

  if (cli.command === "update") {
    await runUpdate()
    process.exit(0)
  }

  // Initialize MCP clients
  try {
    const mcpCount = await initMcpClients()
    if (mcpCount > 0) {
      console.log(`\x1b[38;2;86;95;137m  MCP: ${mcpCount} server(s) connected\x1b[0m`)
    }
  } catch (err) {
    // MCP init is optional, don't fail
  }

  // Cleanup MCP on exit
  process.on("exit", () => disconnectAllMcp())
  process.on("SIGINT", () => {
    disconnectAllMcp()
    process.exit(0)
  })

  if (cli.command === "thread") {
    const result = runThreadCommand(cli.subcommand, cli.threadId)
    
    if (result && cli.subcommand === "continue" || cli.subcommand === "c") {
      await runTUI(result)
    } else {
      process.exit(0)
    }
    return
  }

  if (cli.execute) {
    await runHeadless(cli.execute)
    process.exit(0)
  }

  await runTUI()
}

main().catch((err) => {
  console.error("Error:", err.message)
  process.exit(1)
})
