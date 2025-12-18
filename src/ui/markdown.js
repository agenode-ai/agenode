import { ansi, theme, stripAnsi } from "./tui.js"
import { highlight } from "./syntax.js"

export function renderMarkdown(text, maxWidth) {
  const lines = []
  const rawLines = text.split("\n")
  let inCodeBlock = false
  let codeLanguage = ""
  let codeLines = []

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i]

    if (line.startsWith("```")) {
      if (!inCodeBlock) {
        inCodeBlock = true
        codeLanguage = line.slice(3).trim().toLowerCase()
        codeLines = []
      } else {
        const label = codeLanguage ? ` ${codeLanguage} ` : ""
        lines.push({ type: "code-start", text: `${theme.muted}┌${label}${"─".repeat(Math.max(0, maxWidth - label.length - 2))}${ansi.reset}` })
        
        for (const codeLine of codeLines) {
          const truncated = codeLine.length > maxWidth - 4 ? codeLine.slice(0, maxWidth - 7) + "..." : codeLine
          const highlighted = highlight(truncated, codeLanguage)
          lines.push({ type: "code", text: `${theme.muted}│${ansi.reset} ${highlighted}` })
        }
        
        lines.push({ type: "code-end", text: `${theme.muted}└${"─".repeat(maxWidth - 1)}${ansi.reset}` })
        inCodeBlock = false
        codeLanguage = ""
        codeLines = []
      }
      continue
    }

    if (inCodeBlock) {
      codeLines.push(line)
      continue
    }

    if (line.startsWith("# ")) {
      lines.push({ type: "h1", text: `${theme.primary}${ansi.bold}${line.slice(2)}${ansi.reset}` })
      continue
    }

    if (line.startsWith("## ")) {
      lines.push({ type: "h2", text: `${theme.secondary}${ansi.bold}${line.slice(3)}${ansi.reset}` })
      continue
    }

    if (line.startsWith("### ")) {
      lines.push({ type: "h3", text: `${theme.text}${ansi.bold}${line.slice(4)}${ansi.reset}` })
      continue
    }

    if (line.startsWith("- ") || line.startsWith("* ")) {
      const bullet = `${theme.primary}•${ansi.reset}`
      const { text: content, links: lineLinks } = formatInline(line.slice(2), maxWidth - 4)
      lines.push({ type: "list", text: `${bullet} ${content}`, links: lineLinks })
      continue
    }

    if (/^\d+\.\s/.test(line)) {
      const match = line.match(/^(\d+)\.\s(.*)$/)
      if (match) {
        const num = `${theme.primary}${match[1]}.${ansi.reset}`
        const { text: content, links: lineLinks } = formatInline(match[2], maxWidth - 4)
        lines.push({ type: "list", text: `${num} ${content}`, links: lineLinks })
      }
      continue
    }

    if (line.startsWith("> ")) {
      const { links: lineLinks } = formatInline(line.slice(2), maxWidth)
      lines.push({ type: "quote", text: `${theme.muted}│${ansi.reset} ${ansi.italic}${theme.text}${line.slice(2)}${ansi.reset}`, links: lineLinks })
      continue
    }

    if (line.startsWith("---") || line.startsWith("***") || line.startsWith("___")) {
      lines.push({ type: "hr", text: `${theme.muted}${"─".repeat(maxWidth)}${ansi.reset}` })
      continue
    }

    if (line.trim() === "") {
      lines.push({ type: "empty", text: "" })
      continue
    }

    const { text: formatted, links: lineLinks } = formatInline(line, maxWidth)
    const wrapped = wrapFormattedText(formatted, maxWidth)
    for (let wi = 0; wi < wrapped.length; wi++) {
      lines.push({ type: "text", text: wrapped[wi], links: wi === 0 ? lineLinks : [] })
    }
  }

  if (inCodeBlock && codeLines.length > 0) {
    const label = codeLanguage ? ` ${codeLanguage} ` : ""
    lines.push({ type: "code-start", text: `${theme.muted}┌${label}${"─".repeat(Math.max(0, maxWidth - label.length - 2))}${ansi.reset}` })
    
    for (const codeLine of codeLines) {
      const truncated = codeLine.length > maxWidth - 4 ? codeLine.slice(0, maxWidth - 7) + "..." : codeLine
      const highlighted = highlight(truncated, codeLanguage)
      lines.push({ type: "code", text: `${theme.muted}│${ansi.reset} ${highlighted}` })
    }
    lines.push({ type: "code-end", text: `${theme.muted}└${"─".repeat(maxWidth - 1)}…${ansi.reset}` })
  }

  return lines
}

function formatInline(text, maxWidth, linkCollector = null, lineOffset = 0) {
  let result = text
  const links = []

  result = result.replace(/`([^`]+)`/g, `${theme.bgPanel}${theme.warning} $1 ${ansi.reset}`)

  result = result.replace(/\*\*([^*]+)\*\*/g, `${ansi.bold}$1${ansi.reset}${theme.text}`)
  result = result.replace(/__([^_]+)__/g, `${ansi.bold}$1${ansi.reset}${theme.text}`)

  result = result.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, `${ansi.italic}$1${ansi.reset}${theme.text}`)
  result = result.replace(/(?<!_)_([^_]+)_(?!_)/g, `${ansi.italic}$1${ansi.reset}${theme.text}`)

  const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g
  let match
  let offset = 0
  let tempResult = result
  
  while ((match = linkRegex.exec(text)) !== null) {
    const linkText = match[1]
    const url = match[2]
    const plainBefore = stripAnsi(text.slice(0, match.index))
    
    links.push({
      text: linkText,
      url: url,
      startPos: plainBefore.length,
      endPos: plainBefore.length + linkText.length,
    })
  }
  
  result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g, `${theme.secondary}${ansi.underline}$1${ansi.reset}${theme.text}`)

  if (linkCollector && links.length > 0) {
    linkCollector.push(...links.map(l => ({ ...l, lineOffset })))
  }

  return { text: `${theme.text}${result}${ansi.reset}`, links }
}

export function extractLinks(text) {
  const links = []
  const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g
  let match
  
  while ((match = linkRegex.exec(text)) !== null) {
    links.push({
      text: match[1],
      url: match[2],
      index: match.index,
      fullMatch: match[0],
    })
  }
  
  return links
}

function wrapFormattedText(text, maxWidth) {
  const plainText = stripAnsi(text)
  
  if (plainText.length <= maxWidth) {
    return [text]
  }

  const lines = []
  const words = text.split(" ")
  let currentLine = ""
  let currentLength = 0

  for (const word of words) {
    const wordLength = stripAnsi(word).length
    
    if (currentLength + wordLength + (currentLine ? 1 : 0) <= maxWidth) {
      currentLine += (currentLine ? " " : "") + word
      currentLength += wordLength + (currentLength > 0 ? 1 : 0)
    } else {
      if (currentLine) {
        lines.push(`${theme.text}${currentLine}${ansi.reset}`)
      }
      currentLine = word
      currentLength = wordLength
    }
  }
  
  if (currentLine) {
    lines.push(`${theme.text}${currentLine}${ansi.reset}`)
  }

  return lines
}
