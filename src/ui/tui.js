const ESC = "\x1b"

export const ansi = {
  clear: `${ESC}[2J${ESC}[H`,
  clearLine: `${ESC}[2K`,
  hideCursor: `${ESC}[?25l`,
  showCursor: `${ESC}[?25h`,
  saveCursor: `${ESC}7`,
  restoreCursor: `${ESC}8`,
  
  altScreenOn: `${ESC}[?1049h`,
  altScreenOff: `${ESC}[?1049l`,
  
  mouseOn: `${ESC}[?1000h${ESC}[?1002h${ESC}[?1006h`,
  mouseOff: `${ESC}[?1000l${ESC}[?1002l${ESC}[?1006l`,
  
  moveTo: (x, y) => `${ESC}[${y};${x}H`,
  moveUp: (n = 1) => `${ESC}[${n}A`,
  moveDown: (n = 1) => `${ESC}[${n}B`,
  
  reset: `${ESC}[0m`,
  bold: `${ESC}[1m`,
  dim: `${ESC}[2m`,
  italic: `${ESC}[3m`,
  underline: `${ESC}[4m`,
  
  rgb: (r, g, b) => `${ESC}[38;2;${r};${g};${b}m`,
  bgRgb: (r, g, b) => `${ESC}[48;2;${r};${g};${b}m`,
}

export const theme = {
  primary: ansi.rgb(250, 178, 131),
  secondary: ansi.rgb(122, 162, 247),
  success: ansi.rgb(158, 206, 106),
  warning: ansi.rgb(224, 175, 104),
  error: ansi.rgb(247, 118, 142),
  text: ansi.rgb(192, 202, 245),
  muted: ansi.rgb(86, 95, 137),
  border: ansi.rgb(59, 66, 97),
  bg: ansi.bgRgb(26, 27, 38),
  bgPanel: ansi.bgRgb(36, 40, 59),
  bgHighlight: ansi.bgRgb(41, 46, 66),
}

export const chars = {
  topLeft: "╭",
  topRight: "╮",
  bottomLeft: "╰",
  bottomRight: "╯",
  horizontal: "─",
  vertical: "│",
  teeRight: "├",
  teeLeft: "┤",
  teeDown: "┬",
  teeUp: "┴",
  cross: "┼",
  block: "█",
  dot: "●",
  arrow: "▶",
  check: "✓",
}

export function getTerminalSize() {
  return {
    width: process.stdout.columns || 80,
    height: process.stdout.rows || 24,
  }
}

export function write(str) {
  process.stdout.write(str)
}

export function writeAt(x, y, str) {
  write(ansi.moveTo(x, y) + str)
}

export function drawBox(x, y, width, height, options = {}) {
  const { title, borderColor = theme.border, bgColor = "" } = options
  const bc = borderColor
  const bg = bgColor
  
  writeAt(x, y, `${bc}${chars.topLeft}${chars.horizontal.repeat(width - 2)}${chars.topRight}${ansi.reset}`)
  
  if (title) {
    const titleStr = ` ${title} `
    writeAt(x + 2, y, `${bc}${theme.text}${ansi.bold}${titleStr}${ansi.reset}`)
  }
  
  for (let row = 1; row < height - 1; row++) {
    writeAt(x, y + row, `${bc}${chars.vertical}${ansi.reset}${bg}${" ".repeat(width - 2)}${ansi.reset}${bc}${chars.vertical}${ansi.reset}`)
  }
  
  writeAt(x, y + height - 1, `${bc}${chars.bottomLeft}${chars.horizontal.repeat(width - 2)}${chars.bottomRight}${ansi.reset}`)
}

export function drawText(x, y, text, maxWidth) {
  const lines = wrapText(text, maxWidth)
  lines.forEach((line, i) => {
    writeAt(x, y + i, line)
  })
  return lines.length
}

export function wrapText(text, maxWidth) {
  const words = text.split(" ")
  const lines = []
  let currentLine = ""
  
  for (const word of words) {
    if (currentLine.length + word.length + 1 <= maxWidth) {
      currentLine += (currentLine ? " " : "") + word
    } else {
      if (currentLine) lines.push(currentLine)
      currentLine = word
    }
  }
  if (currentLine) lines.push(currentLine)
  
  return lines
}

export function stripAnsi(str) {
  return str.replace(/\x1b\[[0-9;]*m/g, "")
}

export function truncate(str, maxLen) {
  const clean = stripAnsi(str)
  if (clean.length <= maxLen) return str
  return clean.slice(0, maxLen - 1) + "…"
}

export function truncateAnsi(str, maxLen) {
  const ansiRegex = /\x1b\[[0-9;]*m/g
  let visibleLen = 0
  let result = ""
  let lastIndex = 0
  let match
  
  while ((match = ansiRegex.exec(str)) !== null) {
    const textBefore = str.slice(lastIndex, match.index)
    const remainingSpace = maxLen - visibleLen
    
    if (textBefore.length <= remainingSpace) {
      result += textBefore + match[0]
      visibleLen += textBefore.length
    } else {
      result += textBefore.slice(0, remainingSpace)
      visibleLen = maxLen
      break
    }
    
    lastIndex = match.index + match[0].length
  }
  
  if (visibleLen < maxLen) {
    const remaining = str.slice(lastIndex)
    const remainingSpace = maxLen - visibleLen
    if (remaining.length <= remainingSpace) {
      result += remaining
    } else {
      result += remaining.slice(0, remainingSpace)
    }
  }
  
  result += ansi.reset
  return result
}

export function centerText(text, width) {
  const clean = stripAnsi(text)
  const padding = Math.max(0, Math.floor((width - clean.length) / 2))
  return " ".repeat(padding) + text
}

export function rightAlign(text, width) {
  const clean = stripAnsi(text)
  const padding = Math.max(0, width - clean.length)
  return " ".repeat(padding) + text
}

let activeReaders = 0

export function parseMouseEvent(data) {
  const str = typeof data === "string" ? data : data.toString()
  
  const sgrMatch = str.match(/\x1b\[<(\d+);(\d+);(\d+)([Mm])/)
  if (sgrMatch) {
    const button = parseInt(sgrMatch[1], 10)
    const x = parseInt(sgrMatch[2], 10)
    const y = parseInt(sgrMatch[3], 10)
    const isRelease = sgrMatch[4] === "m"
    
    if (button === 64) return { type: "scroll", direction: "up", x, y }
    if (button === 65) return { type: "scroll", direction: "down", x, y }
    
    if (button === 0 && !isRelease) return { type: "click", button: "left", x, y }
    if (button === 1 && !isRelease) return { type: "click", button: "middle", x, y }
    if (button === 2 && !isRelease) return { type: "click", button: "right", x, y }
    
    if (isRelease) return { type: "release", x, y }
    
    return { type: "mouse", button, x, y, isRelease }
  }
  
  return null
}

export class KeyReader {
  constructor() {
    this.listeners = []
    this.mouseListeners = []
    this.handler = null
    this.dataHandler = null
    this.splitKeys = null
    this.active = false
    this.mouseEnabled = false
  }

  start() {
    if (this.active) return
    
    if (process.stdin.isTTY && activeReaders === 0) {
      process.stdin.setRawMode(true)
    }
    
    if (activeReaders === 0) {
      process.stdin.resume()
    }
    
    this.splitKeys = (input) => {
      const result = [];
      let buffer = '';
      const chars = Array.from(input);
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        buffer += ch;
        if (buffer === '\x1b') continue;
        if (buffer.startsWith('\x1b')) {
          if (/^\x1b\[[0-9;]*[~A-Za-z]$/.test(buffer)) {
            result.push(buffer);
            buffer = '';
          } else if (buffer.length > 6) {
            result.push(buffer);
            buffer = '';
          }
        } else {
          result.push(buffer);
          buffer = '';
        }
      }
      if (buffer) result.push(buffer);
      return result;
    };

    this.dataHandler = (data) => {
      const str = data.toString('utf-8');
      if (str.includes("\x1b[<") || str.includes("\x1b[M")) return;
      const chunks = this.splitKeys(str);
      for (const chunk of chunks) {
        const mouseEvent = parseMouseEvent(chunk);
        if (mouseEvent) {
          this.mouseListeners.forEach(fn => fn(mouseEvent));
          continue;
        }
        const key = this.parseKey(chunk);
        this.listeners.forEach(fn => fn(chunk, key));
      }
    };
    
    process.stdin.on("data", this.dataHandler)
    this.active = true
    activeReaders++
  }

  enableMouse() {
    if (!this.mouseEnabled) {
      write(ansi.mouseOn)
      this.mouseEnabled = true
    }
  }

  disableMouse() {
    if (this.mouseEnabled) {
      write(ansi.mouseOff)
      this.mouseEnabled = false
    }
  }

  stop() {
    if (!this.active) return
    
    this.disableMouse()
    
    if (this.handler) {
      process.stdin.removeListener("keypress", this.handler)
      this.handler = null
    }
    if (this.dataHandler) {
      process.stdin.removeListener("data", this.dataHandler)
      this.dataHandler = null
    }
    this.listeners = []
    this.mouseListeners = []
    this.active = false
    activeReaders--
  }

  onKey(fn) {
    this.listeners.push(fn)
  }

  onMouse(fn) {
    this.mouseListeners.push(fn)
  }

  parseKey(str) {
    const key = {
      name: undefined,
      ctrl: false,
      meta: false,
      shift: false,
    }

    if (str === "\r" || str === "\n") {
      key.name = "return"
    } else if (str === "\x7f" || str === "\b") {
      key.name = "backspace"
    } else if (str === "\x1b") {
      key.name = "escape"
    } else if (str === " ") {
      key.name = "space"
    } else if (str === "\t") {
      key.name = "tab"
    } else if (str === "\x1b[A") {
      key.name = "up"
    } else if (str === "\x1b[B") {
      key.name = "down"
    } else if (str === "\x1b[C") {
      key.name = "right"
    } else if (str === "\x1b[D") {
      key.name = "left"
    } else if (str === "\x1b[H" || str === "\x1b[1~") {
      key.name = "home"
    } else if (str === "\x1b[F" || str === "\x1b[4~") {
      key.name = "end"
    } else if (str === "\x1b[5~") {
      key.name = "pageup"
    } else if (str === "\x1b[6~") {
      key.name = "pagedown"
    } else if (str === "\x1b[3~") {
      key.name = "delete"
    } else if (str.length === 1) {
      const code = str.charCodeAt(0)
      if (code >= 1 && code <= 26) {
        key.ctrl = true
        key.name = String.fromCharCode(code + 96)
      } else {
        key.name = str.toLowerCase()
      }
    }

    return key
  }
}
