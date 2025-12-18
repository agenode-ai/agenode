import { centerText, ansi, theme, chars, write, writeAt, drawBox, getTerminalSize, KeyReader, wrapText, stripAnsi, truncateAnsi } from "./tui.js"
import { renderMarkdown } from "./markdown.js"
import { exec } from "child_process"

const LOGO_SMALL = "◆ agenode"

const COMMANDS = [
  { cmd: "/exit", alias: "/q", desc: "Exit and save thread" },
  { cmd: "/clear", alias: null, desc: "Clear chat and start new thread" },
  { cmd: "/config", alias: null, desc: "Open configuration menu" },
  { cmd: "/threads", alias: null, desc: "List saved threads" },
  { cmd: "/thread", alias: "/id", desc: "Show current thread ID" },
  { cmd: "/save", alias: null, desc: "Save current thread" },
  { cmd: "/permissions", alias: "/perms", desc: "Manage tool permissions" },
  { cmd: "/help", alias: "/?", desc: "Show all commands" },
]

export class Screen {
  constructor() {
    this.size = getTerminalSize()
    this.keyReader = new KeyReader()
    this.messages = []
    this.inputBuffer = ""
    this.inputCursor = 0
    this.scrollOffset = 0
    this.provider = ""
    this.model = ""
    this.status = "ready"
    this.onSubmit = null
    this.onCancel = null
    this.streamingText = ""
    this.isStreaming = false
    this.usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 }
    this.clickableLinks = []
    this.showingCommands = false
    this.selectedCommand = 0
    this.ctrlCPressed = false
    this.ctrlCTimer = null
    this.onExit = null
    this.onConfig = null
    this.onNewThread = null
  }

  init() {
    write(ansi.altScreenOn)
    write(ansi.clear)
    write(ansi.hideCursor)
    
    process.stdout.on("resize", () => {
      this.size = getTerminalSize()
      this.render()
    })

    this.keyReader.start()
    this.keyReader.enableMouse()
    this.keyReader.onKey((str, key) => this.handleKey(str, key))
    this.keyReader.onMouse((event) => this.handleMouse(event))
    
    this.render()
  }

  destroy() {
    write(ansi.showCursor)
    write(ansi.altScreenOff)
    this.keyReader.stop()
  }

  handleMouse(event) {
    if (event.type === "scroll") {
      if (event.direction === "up") {
        if (this.scrollOffset < this.getMaxScroll()) {
          this.scrollOffset += 3
          this.renderMessages()
        }
      } else if (event.direction === "down") {
        if (this.scrollOffset > 0) {
          this.scrollOffset = Math.max(0, this.scrollOffset - 3)
          this.renderMessages()
        }
      }
    } else if (event.type === "click" && event.button === "left") {
      this.handleClick(event.x, event.y)
    }
  }

  handleClick(x, y) {
    for (const link of this.clickableLinks) {
      if (y === link.y && x >= link.x1 && x <= link.x2) {
        this.openUrl(link.url)
        return
      }
    }
  }

  openUrl(url) {
    const platform = process.platform
    let cmd
    
    if (platform === "darwin") {
      cmd = `open "${url}"`
    } else if (platform === "win32") {
      cmd = `start "" "${url}"`
    } else {
      cmd = `xdg-open "${url}" 2>/dev/null || termux-open-url "${url}" 2>/dev/null || echo ""`
    }
    
    exec(cmd, () => {})
  }

  getMaxScroll() {
    const { height } = this.size
    const startY = 3
    const endY = height - 3
    const visibleLines = endY - startY
    
    let totalLines = 0
    for (const msg of this.messages) {
      if (msg.role === "user" || msg.role === "assistant") {
        totalLines += 2 + Math.ceil(msg.content.length / (this.size.width - 8))
      } else if (msg.role === "tool") {
        totalLines += 1 + (msg.output ? Math.min(3, msg.output.split("\n").length) : 0)
      }
    }
    if (this.isStreaming && this.streamingText) {
      totalLines += 2 + Math.ceil(this.streamingText.length / (this.size.width - 8))
    }
    
    return Math.max(0, totalLines - visibleLines)
  }

  setProvider(provider, model) {
    this.provider = provider
    this.model = model
    this.render()
  }

  setStatus(status) {
    this.status = status
    this.renderStatusBar()
  }

  addUsage(usage) {
    if (usage) {
      this.usage.promptTokens += usage.promptTokens || 0
      this.usage.completionTokens += usage.completionTokens || 0
      this.usage.totalTokens += usage.totalTokens || 0
      this.renderStatusBar()
    }
  }

  getUsage() {
    return { ...this.usage }
  }

  resetUsage() {
    this.usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 }
    this.renderStatusBar()
  }

  getFilteredCommands() {
    if (!this.inputBuffer.startsWith("/")) return []
    const search = this.inputBuffer.slice(1).toLowerCase()
    return COMMANDS.filter(c => 
      c.cmd.slice(1).startsWith(search) || 
      (c.alias && c.alias.slice(1).startsWith(search))
    )
  }

  handleKey(str, key) {
    if (!key) return
    
    if (key.ctrl && key.name === "c") {
      if (this.isStreaming && this.onCancel) {
        this.onCancel()
        return
      }
      
      if (this.ctrlCPressed) {
        if (this.ctrlCTimer) clearTimeout(this.ctrlCTimer)
        if (this.onExit) {
          this.onExit()
        } else {
          this.destroy()
          process.exit(0)
        }
        return
      }
      
      this.ctrlCPressed = true
      this.setStatus("press ctrl+c again to exit")
      
      if (this.ctrlCTimer) clearTimeout(this.ctrlCTimer)
      this.ctrlCTimer = setTimeout(() => {
        this.ctrlCPressed = false
        this.setStatus("ready")
      }, 2000)
      return
    }

    if (key.ctrl && key.name === "l") {
      this.messages = []
      this.scrollOffset = 0
      this.render()
      return
    }
    
    if (key.ctrl && key.name === "o") {
      this.onConfig()
      return
    }
    
    if (key.ctrl && key.name === "k") {
      this.showKeysModal()
      return
    }
    
    if (key.ctrl && key.name === "n") {
      this.onNewThread()
      return
    }

    if (this.isStreaming) return

    if (key.name === "escape") {
      if (this.showingCommands) {
        this.showingCommands = false
        this.renderInput()
      }
      return
    }

    if (this.showingCommands) {
      const filtered = this.getFilteredCommands()
      
      if (key.name === "up") {
        this.selectedCommand = Math.max(0, this.selectedCommand - 1)
        this.renderInput()
        return
      }
      
      if (key.name === "down") {
        this.selectedCommand = Math.min(filtered.length - 1, this.selectedCommand + 1)
        this.renderInput()
        return
      }
      
      if (key.name === "tab" || key.name === "return") {
        if (filtered.length > 0 && this.selectedCommand < filtered.length) {
          this.inputBuffer = filtered[this.selectedCommand].cmd
          this.inputCursor = this.inputBuffer.length
          this.showingCommands = false
          
          if (key.name === "return") {
            const text = this.inputBuffer
            this.inputBuffer = ""
            this.inputCursor = 0
            this.renderInput()
            if (this.onSubmit) this.onSubmit(text)
            return
          }
        }
        this.renderInput()
        return
      }
    }

    if (key.name === "return") {
      this.showingCommands = false
      if (this.inputBuffer.trim() && this.onSubmit) {
        const text = this.inputBuffer
        this.inputBuffer = ""
        this.inputCursor = 0
        this.onSubmit(text)
      }
      return
    }

    if (key.name === "backspace") {
      if (this.inputCursor > 0) {
        this.inputBuffer = this.inputBuffer.slice(0, this.inputCursor - 1) + this.inputBuffer.slice(this.inputCursor)
        this.inputCursor--
        this.updateCommandMenu()
        this.renderInput()
      }
      return
    }

    if (key.name === "delete") {
      this.inputBuffer = this.inputBuffer.slice(0, this.inputCursor) + this.inputBuffer.slice(this.inputCursor + 1)
      this.updateCommandMenu()
      this.renderInput()
      return
    }

    if (key.name === "left") {
      if (this.inputCursor > 0) {
        this.inputCursor--
        this.renderInput()
      }
      return
    }

    if (key.name === "right") {
      if (this.inputCursor < this.inputBuffer.length) {
        this.inputCursor++
        this.renderInput()
      }
      return
    }

    if (key.name === "home" || (key.ctrl && key.name === "a")) {
      this.inputCursor = 0
      this.renderInput()
      return
    }

    if (key.name === "end" || (key.ctrl && key.name === "e")) {
      this.inputCursor = this.inputBuffer.length
      this.renderInput()
      return
    }

    if (!this.showingCommands) {
      if (key.name === "up") {
        if (this.scrollOffset > 0) {
          this.scrollOffset--
          this.renderMessages()
        }
        return
      }

      if (key.name === "down") {
        this.scrollOffset++
        this.renderMessages()
        return
      }
    }

    if (key.name === "pageup") {
      this.scrollOffset = Math.max(0, this.scrollOffset - 10)
      this.renderMessages()
      return
    }

    if (key.name === "pagedown") {
      this.scrollOffset += 10
      this.renderMessages()
      return
    }

    if (str && !key.ctrl && !key.meta) {
      this.inputBuffer = this.inputBuffer.slice(0, this.inputCursor) + str + this.inputBuffer.slice(this.inputCursor)
      this.inputCursor++
      this.updateCommandMenu()
      this.renderInput()
    }
  }

  updateCommandMenu() {
    const wasShowing = this.showingCommands
    
    if (this.inputBuffer.startsWith("/") && this.inputBuffer.length > 0) {
      const filtered = this.getFilteredCommands()
      this.showingCommands = filtered.length > 0
      this.selectedCommand = Math.min(this.selectedCommand, Math.max(0, filtered.length - 1))
    } else {
      this.showingCommands = false
    }
    
    if (wasShowing && !this.showingCommands) {
      this.clearCommandMenu()
    }
  }

  clearCommandMenu() {
    const { height } = this.size
    const menuHeight = COMMANDS.length + 3
    const menuWidth = 50
    const menuX = 3
    const menuY = height - 3 - menuHeight
    
    for (let i = 0; i < menuHeight; i++) {
      writeAt(menuX, menuY + i, " ".repeat(menuWidth))
    }
    this.renderMessages()
  }

  addMessage(role, content, options = {}) {
    this.messages.push({ role, content, timestamp: Date.now(), ...options })
    this.scrollOffset = 0
    this.renderMessages()
  }

  startStreaming() {
    this.isStreaming = true
    this.streamingText = ""
    this.setStatus("thinking...")
  }

  appendStream(text) {
    this.streamingText += text
    this.renderMessages()
  }

  endStreaming() {
    if (this.streamingText) {
      this.messages.push({ role: "assistant", content: this.streamingText, timestamp: Date.now() })
    }
    this.streamingText = ""
    this.isStreaming = false
    this.setStatus("ready")
    this.scrollOffset = 0
    this.renderMessages()
  }

  addTool(name, status, output = null) {
    this.messages.push({ role: "tool", name, status, output, timestamp: Date.now() })
    this.renderMessages()
  }

  render() {
    //write(ansi.clear)
    this.renderHeader()
    this.renderMessages()
    this.renderInput()
    this.renderStatusBar()
    this.renderSidebar()
  }

  renderHeader() {
    const { width } = this.size
    const headerY = 1
    
    writeAt(1, headerY, `${theme.bgPanel}${" ".repeat(width)}${ansi.reset}`)
    writeAt(2, headerY, `${theme.bgPanel}${theme.primary}${ansi.bold}${LOGO_SMALL}${ansi.reset}`)
    
    const modelInfo = `${this.provider}/${this.model}`
    writeAt(width - modelInfo.length - 2, headerY, `${theme.bgPanel}${theme.muted}${modelInfo}${ansi.reset}`)
    
    writeAt(1, headerY + 1, `${theme.border}${chars.horizontal.repeat(width)}${ansi.reset}`)
  }

  renderMessages() {
    const { width, height } = this.size
    const startY = 3
    const endY = height - 3
    const msgWidth = width - 6
    const visibleLines = endY - startY
    
    for (let y = startY; y <= endY; y++) {
      writeAt(1, y, " ".repeat(width))
    }
    
    const allLines = []
    
    for (const msg of this.messages) {
      if (msg.role === "user") {
        allLines.push({ type: "label", text: `${theme.secondary}${ansi.bold}You${ansi.reset}` })
        const wrapped = wrapText(msg.content, msgWidth - 2)
        wrapped.forEach(line => allLines.push({ type: "text", text: `  ${theme.text}${line}${ansi.reset}` }))
        allLines.push({ type: "empty", text: "" })
      } else if (msg.role === "assistant") {
        allLines.push({ type: "label", text: `${theme.primary}${ansi.bold}Assistant${ansi.reset}` })
        const mdLines = renderMarkdown(msg.content, msgWidth - 2)
        mdLines.forEach(line => allLines.push({ type: line.type, text: `  ${line.text}`, links: line.links }))
        allLines.push({ type: "empty", text: "" })
      } else if (msg.role === "tool") {
        const icon = msg.status === "done" ? `${theme.success}${chars.check}` : `${theme.warning}${chars.arrow}`
        allLines.push({ type: "tool", text: `  ${icon} ${theme.text}${ansi.bold}${msg.name}${ansi.reset}` })
        if (msg.output) {
          const outLines = msg.output.split("\n").slice(0, 3)
          outLines.forEach(line => {
            const truncated = line.length > msgWidth - 6 ? line.slice(0, msgWidth - 6) + "…" : line
            allLines.push({ type: "toolout", text: `    ${theme.muted}${truncated}${ansi.reset}` })
          })
        }
      } else if (msg.role === "centered") {
        msg.content.split("\n").forEach(line => allLines.push({ type: "text", text: centerText(line, msgWidth) }))
        allLines.push({ type: "empty", text: "" })
      } else if (msg.role === "empty") {
        msg.content.split("\n").forEach(line => allLines.push({ type: "text", text: line }))
        allLines.push({ type: "empty", text: "" })
      }
    }
    
    if (this.isStreaming && this.streamingText) {
      allLines.push({ type: "label", text: `${theme.primary}${ansi.bold}Assistant${ansi.reset}` })
      const mdLines = renderMarkdown(this.streamingText, msgWidth - 2)
      mdLines.forEach(line => allLines.push({ type: line.type, text: `  ${line.text}`, links: line.links }))
    }
    
    const totalLines = allLines.length
    const maxScroll = Math.max(0, totalLines - visibleLines)
    this.scrollOffset = Math.min(this.scrollOffset, maxScroll)
    
    const startLine = Math.max(0, totalLines - visibleLines - this.scrollOffset)
    const displayLines = allLines.slice(startLine, startLine + visibleLines)
    
    this.clickableLinks = []
    
    for (let i = 0; i < visibleLines && i < displayLines.length; i++) {
      const line = displayLines[i]
      if (!line || line.type === "empty") continue
      const truncatedText = truncateAnsi(line.text, msgWidth)
      const screenY = startY + i
      writeAt(2, screenY, truncatedText)
      
      if (line.links && line.links.length > 0) {
        for (const link of line.links) {
          this.clickableLinks.push({
            y: screenY,
            x1: 4 + link.startPos,
            x2: 4 + link.endPos,
            url: link.url,
          })
        }
      }
    }
    
    if (totalLines > visibleLines && maxScroll > 0) {
      const scrollPct = Math.round((1 - this.scrollOffset / maxScroll) * 100)
      writeAt(width - 5, endY, `${theme.muted}${scrollPct}%${ansi.reset}`)
    }
  }

  renderInput() {
    const { width, height } = this.size
    const inputY = height - 2
    
    this.renderCommandMenu()
    
    writeAt(1, inputY - 1, `${theme.border}${chars.horizontal.repeat(width)}${ansi.reset}`)
    writeAt(1, inputY, " ".repeat(width))
    
    const prompt = `${theme.primary}${chars.arrow}${ansi.reset} `
    writeAt(2, inputY, prompt)
    
    const maxInputWidth = width - 6
    let displayInput = this.inputBuffer
    let displayCursor = this.inputCursor
    let scrollOffset = 0
    
    if (this.inputBuffer.length > maxInputWidth) {
      if (this.inputCursor > maxInputWidth - 3) {
        scrollOffset = this.inputCursor - maxInputWidth + 3
      }
      displayInput = this.inputBuffer.slice(scrollOffset, scrollOffset + maxInputWidth)
      displayCursor = this.inputCursor - scrollOffset
      
      if (scrollOffset > 0) {
        displayInput = "…" + displayInput.slice(1)
      }
      if (scrollOffset + maxInputWidth < this.inputBuffer.length) {
        displayInput = displayInput.slice(0, -1) + "…"
      }
    }
    
    writeAt(4, inputY, `${theme.text}${displayInput}${ansi.reset}`)
    
    if (!this.isStreaming) {
      writeAt(4 + displayCursor, inputY, ansi.showCursor)
    }
  }

  renderCommandMenu() {
    const { width, height } = this.size
    const menuHeight = COMMANDS.length + 2
    const menuWidth = 42
    const menuX = 3
    const menuY = height - 3 - menuHeight
    
    if (!this.showingCommands) return
    
    for (let i = 0; i < menuHeight; i++) {
      writeAt(menuX, menuY + i, " ".repeat(menuWidth + 2))
    }
    
    const filtered = this.getFilteredCommands()
    if (filtered.length === 0) return
    
    const boxHeight = filtered.length + 2
    const startY = height - 3 - boxHeight
    
    writeAt(menuX, startY, `${theme.border}${chars.topLeft}${chars.horizontal.repeat(menuWidth)}${chars.topRight}${ansi.reset}`)
    
    for (let i = 0; i < filtered.length; i++) {
      const cmd = filtered[i]
      const isSelected = i === this.selectedCommand
      const bg = isSelected ? theme.bgHighlight : ""
      const indicator = isSelected ? `${theme.primary}▶${ansi.reset}` : " "
      const cmdText = cmd.alias ? `${cmd.cmd} ${theme.muted}${cmd.alias}${ansi.reset}` : cmd.cmd
      const desc = cmd.desc
      const line = `${indicator} ${theme.secondary}${cmd.cmd}${ansi.reset}${cmd.alias ? ` ${theme.muted}${cmd.alias}` : ""}${ansi.reset}`
      const descPart = `${theme.muted}${desc}${ansi.reset}`
      const padding = menuWidth - stripAnsi(line).length - stripAnsi(descPart).length - 1
      
      writeAt(menuX, startY + 1 + i, `${theme.border}${chars.vertical}${ansi.reset}${bg}${line}${" ".repeat(Math.max(1, padding))}${descPart}${ansi.reset}${theme.border}${chars.vertical}${ansi.reset}`)
    }
    
    writeAt(menuX, startY + filtered.length + 1, `${theme.border}${chars.bottomLeft}${chars.horizontal.repeat(menuWidth)}${chars.bottomRight}${ansi.reset}`)
    
    const hint = `${theme.muted}↑↓ navigate  tab complete  enter select  esc close${ansi.reset}`
    writeAt(menuX + 2, startY + filtered.length + 2, hint)
  }

  formatTokens(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + "M"
    if (n >= 1000) return (n / 1000).toFixed(1) + "K"
    return n.toString()
  }

  renderStatusBar() {
    const { width, height } = this.size
    const statusY = height
    
    writeAt(1, statusY, `${theme.bgPanel}${" ".repeat(width)}${ansi.reset}`)
    
    const statusIcon = this.status === "ready" ? `${theme.success}${chars.dot}` : `${theme.warning}${chars.dot}`
    writeAt(2, statusY, `${theme.bgPanel}${statusIcon} ${theme.muted}${this.status}${ansi.reset}`)
    
    const tokensDisplay = this.usage.totalTokens > 0
      ? `tokens: ${this.formatTokens(this.usage.totalTokens)} (${this.formatTokens(this.usage.promptTokens)}↑ ${this.formatTokens(this.usage.completionTokens)}↓)`
      : ""
    
    const help = "ctrl+k: help"
    const rightText = tokensDisplay ? `${tokensDisplay} | ${help}` : help
    writeAt(width - rightText.length - 2, statusY, `${theme.bgPanel}${theme.muted}${rightText}${ansi.reset}`)
  }

  renderSidebar() {
  }

  showKeysModal() {
    const { width, height } = this.size
    
    const boxWidth = Math.min(70, width - 10)
    const boxHeight = 12
    const boxX = Math.floor((width - boxWidth) / 2)
    const boxY = Math.floor((height - boxHeight) / 2)
    let key;
    
    // Draw modal background
    for (let y = boxY; y < boxY + boxHeight; y++) {
      writeAt(boxX, y, `${" ".repeat(boxWidth)}`)
    }
    
    // Draw border
    writeAt(boxX, boxY, `${theme.border}${chars.topLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.topRight}${ansi.reset}`)
    for (let y = boxY + 1; y < boxY + boxHeight - 1; y++) {
      writeAt(boxX, y, `${theme.border}${chars.vertical}${ansi.reset}`)
      writeAt(boxX + boxWidth - 1, y, `${theme.border}${chars.vertical}${ansi.reset}`)
    }
    writeAt(boxX, boxY + boxHeight - 1, `${theme.border}${chars.bottomLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.bottomRight}${ansi.reset}`)
    
    // Title
    writeAt(boxX + 2, boxY, `${theme.primary}${ansi.bold} Keys & Help ${ansi.reset}`)
    
    // Keys
    key = { name: "ctrl+n", desc: "New Thread" }
    writeAt(boxX + 2, boxY + 2, `${theme.muted}${key.name}${ansi.reset}`)
    writeAt(boxWidth - key.desc.length, boxY + 2, `${theme.bgPanel}${theme.text}${key.desc}${ansi.reset}`)
    
    key = { name: "ctrl+c", desc: "Cancel model actions" }
    writeAt(boxX + 2, boxY + 3, `${theme.muted}${key.name}${ansi.reset}`)
    writeAt(boxWidth - key.desc.length, boxY + 3, `${theme.bgPanel}${theme.text}${key.desc}${ansi.reset}`)
    
    key = { name: "ctrl+o", desc: "Configuration" }
    writeAt(boxX + 2, boxY + 4, `${theme.muted}${key.name}${ansi.reset}`)
    writeAt(boxWidth - key.desc.length, boxY + 4, `${theme.bgPanel}${theme.text}${key.desc}${ansi.reset}`)
    
    key = { name: "ctrl+l", desc: "Clear chat" }
    writeAt(boxX + 2, boxY + 5, `${theme.muted}${key.name}${ansi.reset}`)
    writeAt(boxWidth - key.desc.length, boxY + 5, `${theme.bgPanel}${theme.text}${key.desc}${ansi.reset}`)
    
    writeAt(boxX + 2, boxY + 7, `${theme.muted}Commands:${ansi.reset} ${theme.text}Type / to display list of commands.${ansi.reset}`)
    
    // Footer
    writeAt(boxX + 2, boxY + 10, `${theme.muted}Press any key to ${theme.bgHighlight + theme.success} Accept ${ansi.reset}`)
    
    const kr = new KeyReader()
    kr.onKey((str, key) => {
      if (key.ctrl && key.name === "k") return
      if (!(key.ctrl && key.name === "o")) this.render()
      kr.stop()
    })
    kr.start()
  }

  showPermissionPrompt({ type, command, reason, onAllow, onDeny }) {
    const { width, height } = this.size
    
    const boxWidth = Math.min(70, width - 10)
    const boxHeight = 10
    const boxX = Math.floor((width - boxWidth) / 2)
    const boxY = Math.floor((height - boxHeight) / 2)
    
    // Draw modal background
    for (let y = boxY; y < boxY + boxHeight; y++) {
      writeAt(boxX, y, `${" ".repeat(boxWidth)}`)
    }
    
    // Draw border
    writeAt(boxX, boxY, `${theme.border}${chars.topLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.topRight}${ansi.reset}`)
    for (let y = boxY + 1; y < boxY + boxHeight - 1; y++) {
      writeAt(boxX, y, `${theme.border}${chars.vertical}${ansi.reset}`)
      writeAt(boxX + boxWidth - 1, y, `${theme.border}${chars.vertical}${ansi.reset}`)
    }
    writeAt(boxX, boxY + boxHeight - 1, `${theme.border}${chars.bottomLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.bottomRight}${ansi.reset}`)
    
    // Title
    const warningIcon = `${"\x1b[38;2;247;118;142m"}⚠${ansi.reset}`
    writeAt(boxX + 2, boxY + 1, `${warningIcon} ${ansi.bold}${"\x1b[38;2;247;118;142m"}Dangerous Command${ansi.reset}`)
    
    // Reason
    writeAt(boxX + 2, boxY + 3, `${theme.muted}Reason:${ansi.reset} ${"\x1b[38;2;224;175;104m"}${reason}${ansi.reset}`)
    
    // Command (truncated)
    const cmdDisplay = command.length > boxWidth - 12 ? command.slice(0, boxWidth - 15) + "..." : command
    writeAt(boxX + 2, boxY + 4, `${theme.muted}Command:${ansi.reset} ${theme.text}${cmdDisplay}${ansi.reset}`)
    
    // Buttons
    writeAt(boxX + 2, boxY + 6, `${theme.muted}Press:${ansi.reset}`)
    writeAt(boxX + 2, boxY + 7, `  ${theme.success}[y]${ansi.reset} Allow once    ${"\x1b[38;2;247;118;142m"}[n]${ansi.reset} Deny    ${theme.muted}[a]${ansi.reset} Always allow`)
    
    // Pause normal input handling and wait for response
    const originalHandler = this.keyReader.onKeyHandler
    
    this.keyReader.onKey((str, key) => {
      if (!key) return
      
      const char = str?.toLowerCase()
      
      if (char === "y" || key.name === "return") {
        this.keyReader.onKeyHandler = originalHandler
        this.render()
        onAllow()
      } else if (char === "n" || key.name === "escape") {
        this.keyReader.onKeyHandler = originalHandler
        this.render()
        onDeny()
      } else if (char === "a") {
        // Import dynamically to avoid circular deps
        import("../permission/permission.js").then(({ configure }) => {
          configure("bash_dangerous", "allow")
        })
        this.keyReader.onKeyHandler = originalHandler
        this.render()
        onAllow()
      }
    })
  }
}
