import { listThreads, loadThread, deleteThread, getThreadSummary } from "../thread/thread.js"
import { createRequire } from "module"

const require = createRequire(import.meta.url)
const { version: VERSION } = require("../../package.json")

const dim = "\x1b[38;2;86;95;137m"
const primary = "\x1b[38;2;250;178;131m"
const secondary = "\x1b[38;2;122;162;247m"
const success = "\x1b[38;2;158;206;106m"
const reset = "\x1b[0m"
const bold = "\x1b[1m"

const LOGO_SMALL = `${primary}agenode${reset} ${dim}v${VERSION}${reset}`

const HELP_TEXT = `
  ${primary}${bold}agenode${reset} ${dim}─ Lightweight AI Coding Agent${reset}

  ${bold}USAGE${reset}
    ${secondary}agenode${reset}                      Start interactive mode
    ${secondary}agenode${reset} ${dim}<command>${reset}            Run a command
    ${secondary}agenode${reset} ${dim}-e "prompt"${reset}          Execute prompt and exit

  ${bold}COMMANDS${reset}
    ${secondary}help${reset}                         Show this help message
    ${secondary}update${reset}                       Update to latest version
    ${secondary}thread list${reset}                  List saved threads
    ${secondary}thread continue${reset} ${dim}<id>${reset}         Continue a thread
    ${secondary}thread show${reset} ${dim}<id>${reset}             Show thread details
    ${secondary}thread delete${reset} ${dim}<id>${reset}           Delete a thread

  ${bold}OPTIONS${reset}
    ${secondary}-v, --version${reset}                Show version
    ${secondary}-h, --help${reset}                   Show this help
    ${secondary}-e, --execute${reset} ${dim}<prompt>${reset}       Run single prompt

  ${bold}INTERACTIVE COMMANDS${reset}
    ${secondary}/help${reset}                        Show commands
    ${secondary}/clear${reset}                       Clear chat, new thread
    ${secondary}/save${reset}                        Save current thread
    ${secondary}/threads${reset}                     List saved threads
    ${secondary}/config${reset}                      Open settings
    ${secondary}/exit${reset}                        Exit and save

  ${bold}EXAMPLES${reset}
    ${dim}$${reset} agenode
    ${dim}$${reset} agenode -e "create a hello world in javascript"
    ${dim}$${reset} agenode thread list
    ${dim}$${reset} agenode thread continue a1b2c3d4

  ${bold}ENVIRONMENT${reset}
    ${secondary}OPENAI_API_KEY${reset}               OpenAI API key
    ${secondary}GOOGLE_API_KEY${reset}               Google AI API key

  ${dim}Config: ~/.agenode/config.json${reset}
  ${dim}Threads: ~/.agenode/threads/${reset}
`

export function parseArgs(args) {
  const result = {
    command: null,
    subcommand: null,
    threadId: null,
    execute: null,
    showHelp: false,
    showVersion: false,
  }

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]

    if (arg === "-v" || arg === "--version" || arg === "version") {
      result.showVersion = true
      return result
    }

    if (arg === "-h" || arg === "--help" || arg === "help") {
      result.showHelp = true
      return result
    }

    if (arg === "-e" || arg === "--execute") {
      result.execute = args[i + 1] || ""
      return result
    }

    if (arg === "update") {
      result.command = "update"
      return result
    }

    if (arg === "thread") {
      result.command = "thread"
      result.subcommand = args[i + 1] || "list"
      result.threadId = args[i + 2] || null
      return result
    }
  }

  return result
}

export function showVersion() {
  console.log(`\n  ${primary}${bold}agenode${reset} ${dim}v${VERSION}${reset}\n`)
}

export function showHelp() {
  console.log(HELP_TEXT)
}

export async function runUpdate() {
  const { execSync } = await import("child_process")
  
  console.log(`\n  ${dim}Checking for updates...${reset}`)
  
  try {
    execSync("npm update -g agenode", { stdio: "inherit" })
    console.log(`\n  ${success}✓${reset} ${bold}agenode updated successfully!${reset}\n`)
  } catch (err) {
    console.error(`\n  ${"\x1b[38;2;247;118;142m"}✗${reset} Failed to update: ${err.message}\n`)
    process.exit(1)
  }
}

export function runThreadCommand(subcommand, threadId) {
  switch (subcommand) {
    case "list":
    case "ls":
      return threadList()
    case "continue":
    case "c":
      return threadContinue(threadId)
    case "delete":
    case "rm":
      return threadDelete(threadId)
    case "show":
    case "info":
      return threadShow(threadId)
    default:
      console.error(`Unknown thread command: ${subcommand}`)
      console.log("Available commands: list, continue, delete, show")
      return null
  }
}

function threadList() {
  const threads = listThreads()
  
  if (threads.length === 0) {
    console.log("No saved threads.")
    return null
  }
  
  const dim = "\x1b[38;2;86;95;137m"
  const primary = "\x1b[38;2;250;178;131m"
  const success = "\x1b[38;2;158;206;106m"
  const error = "\x1b[38;2;247;118;142m"
  const reset = "\x1b[0m"
  const bold = "\x1b[1m"
  
  console.log(`\n  ${bold}Saved Threads:${reset}\n`)
  
  for (const t of threads) {
    const thread = loadThread(t.id)
    const summary = thread ? getThreadSummary(thread) : t
    
    const date = new Date(t.updatedAt).toLocaleDateString()
    const tokens = summary.tokens || 0
    const title = (summary.title || t.preview || "Untitled").slice(0, 50)
    
    // Build file changes string
    let changes = ""
    if (summary.files > 0) {
      const adds = summary.additions > 0 ? `${success}+${summary.additions}${reset}` : ""
      const dels = summary.deletions > 0 ? `${error}-${summary.deletions}${reset}` : ""
      changes = ` ${dim}│${reset} ${summary.files} files ${[adds, dels].filter(Boolean).join(" ")}`
    }
    
    console.log(`  ${primary}${t.id}${reset} ${dim}│${reset} ${bold}${title}${reset}`)
    console.log(`           ${dim}│${reset} ${summary.messages} msgs ${dim}│${reset} ${tokens} tokens ${dim}│${reset} ${date}${changes}`)
    console.log()
  }
  
  console.log(`  ${dim}Use: agenode thread continue <id>${reset}\n`)
  return null
}

function threadContinue(id) {
  if (!id) {
    console.error("Error: Thread ID required")
    console.log("Usage: agenode thread continue <id>")
    return null
  }
  
  const thread = loadThread(id)
  
  if (!thread) {
    console.error(`Error: Thread '${id}' not found`)
    return null
  }
  
  return thread
}

function threadDelete(id) {
  if (!id) {
    console.error("Error: Thread ID required")
    console.log("Usage: agenode thread delete <id>")
    return null
  }
  
  const success = deleteThread(id)
  
  if (success) {
    console.log(`✓ Thread '${id}' deleted`)
  } else {
    console.error(`Error: Thread '${id}' not found`)
  }
  
  return null
}

function threadShow(id) {
  if (!id) {
    console.error("Error: Thread ID required")
    console.log("Usage: agenode thread show <id>")
    return null
  }
  
  const thread = loadThread(id)
  
  if (!thread) {
    console.error(`Error: Thread '${id}' not found`)
    return null
  }
  
  const summary = getThreadSummary(thread)
  
  const dim = "\x1b[38;2;86;95;137m"
  const primary = "\x1b[38;2;250;178;131m"
  const secondary = "\x1b[38;2;122;162;247m"
  const success = "\x1b[38;2;158;206;106m"
  const error = "\x1b[38;2;247;118;142m"
  const reset = "\x1b[0m"
  const bold = "\x1b[1m"
  
  console.log()
  console.log(`  ${primary}◆${reset} ${bold}${summary.title}${reset}`)
  console.log()
  console.log(`  ${dim}ID:${reset}       ${thread.id}`)
  console.log(`  ${dim}Provider:${reset} ${thread.provider}/${thread.model}`)
  console.log(`  ${dim}Messages:${reset} ${summary.messages}`)
  console.log(`  ${dim}Tokens:${reset}   ${summary.tokens} ${dim}(${thread.usage?.promptTokens || 0}↑ ${thread.usage?.completionTokens || 0}↓)${reset}`)
  
  if (summary.files > 0) {
    const adds = summary.additions > 0 ? `${success}+${summary.additions}${reset}` : ""
    const dels = summary.deletions > 0 ? `${error}-${summary.deletions}${reset}` : ""
    console.log(`  ${dim}Files:${reset}    ${summary.files} changed ${[adds, dels].filter(Boolean).join(" ")}`)
  }
  
  console.log(`  ${dim}Created:${reset}  ${new Date(thread.createdAt).toLocaleString()}`)
  console.log(`  ${dim}Updated:${reset}  ${new Date(thread.updatedAt).toLocaleString()}`)
  console.log()
  
  if (thread.messages && thread.messages.length > 0) {
    console.log(`  ${bold}Recent Messages:${reset}`)
    console.log(`  ${dim}${"─".repeat(56)}${reset}`)
    
    for (const msg of thread.messages.slice(-6)) {
      const role = msg.role === "user" ? `${secondary}You${reset}` : `${primary}Assistant${reset}`
      const content = msg.content?.slice(0, 80) || ""
      const preview = content.length >= 80 ? content + "..." : content
      console.log(`  ${role}: ${preview.replace(/\n/g, " ")}`)
    }
    
    if (thread.messages.length > 6) {
      console.log(`  ${dim}... and ${thread.messages.length - 6} more messages${reset}`)
    }
  }
  
  console.log()
  console.log(`  ${dim}Continue: ${secondary}agenode thread continue ${thread.id}${reset}`)
  console.log()
  return null
}

export { VERSION }
