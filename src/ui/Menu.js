import { ansi, theme, chars, write, writeAt, getTerminalSize, KeyReader } from "./tui.js"

export class Menu {
  constructor(options = {}) {
    this.title = options.title || "Menu"
    this.items = options.items || []
    this.selectedIndex = 0
    this.keyReader = new KeyReader()
    this.size = getTerminalSize()
    this.onSelect = null
    this.onCancel = null
  }

  async show() {
    return new Promise((resolve) => {
      write(ansi.clear)
      write(ansi.hideCursor)
      
      this.resizeHandler = () => {
        this.size = getTerminalSize()
        this.render()
      }
      process.stdout.on("resize", this.resizeHandler)

      this.keyReader.start()
      this.keyReader.onKey((str, key) => {
        if (!key) return
        
        if (key.ctrl && key.name === "c") {
          this.cleanup()
          if (this.onCancel) this.onCancel()
          resolve(null)
          return
        }

        if (key.name === "escape") {
          this.cleanup()
          resolve(null)
          return
        }

        if (key.name === "up" || key.name === "k") {
          this.selectedIndex = Math.max(0, this.selectedIndex - 1)
          this.render()
        }

        if (key.name === "down" || key.name === "j") {
          this.selectedIndex = Math.min(this.items.length - 1, this.selectedIndex + 1)
          this.render()
        }

        if (key.name === "return") {
          const item = this.items[this.selectedIndex]
          this.cleanup()
          if (this.onSelect) this.onSelect(item)
          resolve(item)
        }
      })

      this.render()
    })
  }

  cleanup() {
    this.keyReader.stop()
    if (this.resizeHandler) {
      process.stdout.removeListener("resize", this.resizeHandler)
    }
    write(ansi.showCursor)
  }

  render() {
    write(ansi.clear)
    const { width, height } = this.size
    
    const boxWidth = Math.min(60, width - 4)
    const boxHeight = Math.min(this.items.length + 6, height - 4)
    const startX = Math.floor((width - boxWidth) / 2)
    const startY = Math.floor((height - boxHeight) / 2)

    writeAt(startX, startY, `${theme.border}${chars.topLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.topRight}${ansi.reset}`)
    
    writeAt(startX + 2, startY, `${theme.primary}${ansi.bold} ${this.title} ${ansi.reset}`)

    for (let i = 1; i < boxHeight - 1; i++) {
      writeAt(startX, startY + i, `${theme.border}${chars.vertical}${ansi.reset}${" ".repeat(boxWidth - 2)}${theme.border}${chars.vertical}${ansi.reset}`)
    }

    writeAt(startX, startY + boxHeight - 1, `${theme.border}${chars.bottomLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.bottomRight}${ansi.reset}`)

    const itemStartY = startY + 2
    this.items.forEach((item, index) => {
      const isSelected = index === this.selectedIndex
      const prefix = isSelected ? `${theme.primary}${chars.arrow}` : " "
      const bg = isSelected ? theme.bgHighlight : ""
      const fg = isSelected ? theme.text : theme.muted
      
      const label = item.label || item.name || item
      const displayText = label.slice(0, boxWidth - 6)
      
      writeAt(startX + 2, itemStartY + index, `${bg}${prefix} ${fg}${displayText}${" ".repeat(boxWidth - displayText.length - 6)}${ansi.reset}`)
    })

    const helpText = "↑↓ navigate • enter select • esc cancel"
    writeAt(startX + 2, startY + boxHeight - 2, `${theme.muted}${helpText}${ansi.reset}`)
  }
}

export class InputPrompt {
  constructor(options = {}) {
    this.label = options.label || "Input:"
    this.placeholder = options.placeholder || ""
    this.value = options.value || ""
    this.password = options.password || false
    this.keyReader = new KeyReader()
    this.size = getTerminalSize()
    this.cursor = this.value.length
  }

  async show() {
    return new Promise((resolve) => {
      write(ansi.clear)
      
      this.resizeHandler = () => {
        this.size = getTerminalSize()
        this.render()
      }
      process.stdout.on("resize", this.resizeHandler)

      this.keyReader.start()
      this.keyReader.onKey((str, key) => {
        if (!key) return

        if (key.ctrl && key.name === "c") {
          this.cleanup()
          resolve(null)
          return
        }

        if (key.name === "escape") {
          this.cleanup()
          resolve(null)
          return
        }

        if (key.name === "return") {
          this.cleanup()
          resolve(this.value)
          return
        }

        if (key.name === "backspace") {
          if (this.cursor > 0) {
            this.value = this.value.slice(0, this.cursor - 1) + this.value.slice(this.cursor)
            this.cursor--
            this.render()
          }
          return
        }

        if (key.name === "left") {
          if (this.cursor > 0) {
            this.cursor--
            this.render()
          }
          return
        }

        if (key.name === "right") {
          if (this.cursor < this.value.length) {
            this.cursor++
            this.render()
          }
          return
        }

        if (str && !key.ctrl && !key.meta) {
          this.value = this.value.slice(0, this.cursor) + str + this.value.slice(this.cursor)
          this.cursor++
          this.render()
        }
      })

      this.render()
    })
  }

  cleanup() {
    this.keyReader.stop()
    if (this.resizeHandler) {
      process.stdout.removeListener("resize", this.resizeHandler)
    }
  }

  render() {
    write(ansi.clear)
    const { width, height } = this.size

    const boxWidth = Math.min(60, width - 4)
    const boxHeight = 7
    const startX = Math.floor((width - boxWidth) / 2)
    const startY = Math.floor((height - boxHeight) / 2)

    writeAt(startX, startY, `${theme.border}${chars.topLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.topRight}${ansi.reset}`)

    for (let i = 1; i < boxHeight - 1; i++) {
      writeAt(startX, startY + i, `${theme.border}${chars.vertical}${ansi.reset}${" ".repeat(boxWidth - 2)}${theme.border}${chars.vertical}${ansi.reset}`)
    }

    writeAt(startX, startY + boxHeight - 1, `${theme.border}${chars.bottomLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.bottomRight}${ansi.reset}`)

    writeAt(startX + 2, startY + 1, `${theme.text}${ansi.bold}${this.label}${ansi.reset}`)

    const inputWidth = boxWidth - 6
    const displayValue = this.password ? "*".repeat(this.value.length) : this.value
    const display = displayValue.slice(0, inputWidth) || `${theme.muted}${this.placeholder}${ansi.reset}`
    
    writeAt(startX + 2, startY + 3, `${theme.bgPanel} ${theme.text}${display}${" ".repeat(Math.max(0, inputWidth - displayValue.length))} ${ansi.reset}`)

    const cursorX = startX + 3 + Math.min(this.cursor, inputWidth)
    writeAt(cursorX, startY + 3, ansi.showCursor)

    writeAt(startX + 2, startY + 5, `${theme.muted}enter confirm • esc cancel${ansi.reset}`)
  }
}

export class Form {
  constructor(options = {}) {
    this.title = options.title || "Form"
    this.fields = options.fields || []
    this.values = {}
    this.currentField = 0
    this.keyReader = new KeyReader()
    this.size = getTerminalSize()
    this.editingField = false
    this.editBuffer = ""
    this.editCursor = 0
    
    for (const field of this.fields) {
      this.values[field.name] = field.default || ""
    }
  }

  async show() {
    return new Promise((resolve) => {
      write(ansi.clear)
      write(ansi.hideCursor)

      this.resizeHandler = () => {
        this.size = getTerminalSize()
        this.render()
      }
      process.stdout.on("resize", this.resizeHandler)

      this.keyReader.start()
      this.keyReader.onKey((str, key) => {
        if (!key) return

        if (key.ctrl && key.name === "c") {
          this.cleanup()
          resolve(null)
          return
        }

        if (key.name === "escape") {
          if (this.editingField) {
            this.editingField = false
            this.render()
          } else {
            this.cleanup()
            resolve(null)
          }
          return
        }

        if (this.editingField) {
          this.handleEditKey(str, key, resolve)
        } else {
          this.handleNavKey(str, key, resolve)
        }
      })

      this.render()
    })
  }

  handleNavKey(str, key, resolve) {
    if (key.name === "up" || key.name === "k") {
      this.currentField = Math.max(0, this.currentField - 1)
      this.render()
    }

    if (key.name === "down" || key.name === "j") {
      this.currentField = Math.min(this.fields.length, this.currentField + 1)
      this.render()
    }

    if (key.name === "return") {
      if (this.currentField === this.fields.length) {
        this.cleanup()
        resolve(this.values)
      } else {
        const field = this.fields[this.currentField]
        if (field.type === "select") {
          const options = field.options || []
          const currentIndex = options.indexOf(this.values[field.name])
          const nextIndex = (currentIndex + 1) % options.length
          this.values[field.name] = options[nextIndex]
          this.render()
        } else {
          this.editingField = true
          this.editBuffer = this.values[field.name] || ""
          this.editCursor = this.editBuffer.length
          this.render()
        }
      }
    }
  }

  handleEditKey(str, key, resolve) {
    const field = this.fields[this.currentField]

    if (key.name === "return") {
      this.values[field.name] = this.editBuffer
      this.editingField = false
      this.render()
      return
    }

    if (key.name === "backspace") {
      if (this.editCursor > 0) {
        this.editBuffer = this.editBuffer.slice(0, this.editCursor - 1) + this.editBuffer.slice(this.editCursor)
        this.editCursor--
        this.render()
      }
      return
    }

    if (key.name === "left") {
      if (this.editCursor > 0) {
        this.editCursor--
        this.render()
      }
      return
    }

    if (key.name === "right") {
      if (this.editCursor < this.editBuffer.length) {
        this.editCursor++
        this.render()
      }
      return
    }

    if (key.name === "home" || (key.ctrl && key.name === "a")) {
      this.editCursor = 0
      this.render()
      return
    }

    if (key.name === "end" || (key.ctrl && key.name === "e")) {
      this.editCursor = this.editBuffer.length
      this.render()
      return
    }

    if (key.name === "delete") {
      if (this.editCursor < this.editBuffer.length) {
        this.editBuffer = this.editBuffer.slice(0, this.editCursor) + this.editBuffer.slice(this.editCursor + 1)
        this.render()
      }
      return
    }

    if (str && !key.ctrl && !key.meta) {
      this.editBuffer = this.editBuffer.slice(0, this.editCursor) + str + this.editBuffer.slice(this.editCursor)
      this.editCursor++
      this.render()
    }
  }

  cleanup() {
    this.keyReader.stop()
    if (this.resizeHandler) {
      process.stdout.removeListener("resize", this.resizeHandler)
    }
    write(ansi.showCursor)
  }

  render() {
    write(ansi.clear)
    const { width, height } = this.size

    const boxWidth = Math.min(70, width - 4)
    const boxHeight = Math.min(this.fields.length * 2 + 8, height - 4)
    const startX = Math.floor((width - boxWidth) / 2)
    const startY = Math.floor((height - boxHeight) / 2)

    writeAt(startX, startY, `${theme.border}${chars.topLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.topRight}${ansi.reset}`)
    writeAt(startX + 2, startY, `${theme.primary}${ansi.bold} ${this.title} ${ansi.reset}`)

    for (let i = 1; i < boxHeight - 1; i++) {
      writeAt(startX, startY + i, `${theme.border}${chars.vertical}${ansi.reset}${" ".repeat(boxWidth - 2)}${theme.border}${chars.vertical}${ansi.reset}`)
    }

    writeAt(startX, startY + boxHeight - 1, `${theme.border}${chars.bottomLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.bottomRight}${ansi.reset}`)

    let y = startY + 2
    this.fields.forEach((field, index) => {
      const isSelected = index === this.currentField
      const isEditing = this.editingField && isSelected
      const prefix = isEditing ? `${theme.success}✎` : (isSelected ? `${theme.primary}${chars.arrow}` : " ")
      const labelColor = isSelected ? theme.text : theme.muted
      const editIndicator = isEditing ? ` ${theme.success}(editing)${ansi.reset}` : ""

      writeAt(startX + 2, y, `${prefix} ${labelColor}${ansi.bold}${field.label}${ansi.reset}${editIndicator}`)

      const value = isEditing ? this.editBuffer : (this.values[field.name] || "")
      const rawValue = field.password ? "*".repeat(value.length) : value
      const placeholder = field.placeholder || ""
      
      const inputWidth = boxWidth - 10
      const bg = isEditing ? theme.bgHighlight : (isSelected ? theme.bgPanel : theme.bgPanel)
      const border = isEditing ? theme.success : theme.border
      
      let displayValue = rawValue
      let displayCursor = this.editCursor
      let scrollOffset = 0
      
      if (isEditing && rawValue.length > inputWidth) {
        if (this.editCursor > inputWidth - 3) {
          scrollOffset = this.editCursor - inputWidth + 3
        }
        displayValue = rawValue.slice(scrollOffset, scrollOffset + inputWidth)
        displayCursor = this.editCursor - scrollOffset
        
        if (scrollOffset > 0) {
          displayValue = "…" + displayValue.slice(1)
        }
        if (scrollOffset + inputWidth < rawValue.length) {
          displayValue = displayValue.slice(0, -1) + "…"
        }
      } else if (rawValue.length > inputWidth) {
        displayValue = rawValue.slice(-inputWidth + 1)
        displayValue = "…" + displayValue.slice(1)
      }
      
      const display = displayValue || `${theme.muted}${placeholder}${ansi.reset}`
      const padding = Math.max(0, inputWidth - displayValue.length)
      
      writeAt(startX + 4, y + 1, `${border}[${ansi.reset}${bg}${theme.text}${display}${" ".repeat(padding)}${ansi.reset}${border}]${ansi.reset}`)

      if (isEditing) {
        const cursorX = startX + 5 + Math.min(displayCursor, inputWidth)
        writeAt(cursorX, y + 1, ansi.showCursor)
      }

      y += 2
    })

    const isSubmitSelected = this.currentField === this.fields.length
    const submitBg = isSubmitSelected ? theme.primary : theme.bgPanel
    const submitFg = isSubmitSelected ? ansi.bold : ""
    writeAt(startX + 2, y + 1, `${submitBg}${submitFg}  Save  ${ansi.reset}`)

    const helpText = this.editingField 
      ? "type to edit • enter save • esc cancel" 
      : "↑↓ navigate • enter select • esc back"
    writeAt(startX + 2, startY + boxHeight - 2, `${theme.muted}${helpText}${ansi.reset}`)
  }
}

export class Confirm {
  constructor(options = {}) {
    this.message = options.message || "Are you sure?"
    this.confirmLabel = options.confirmLabel || "Yes"
    this.cancelLabel = options.cancelLabel || "No"
    this.selected = false
    this.keyReader = new KeyReader()
    this.size = getTerminalSize()
  }

  async show() {
    return new Promise((resolve) => {
      write(ansi.clear)
      write(ansi.hideCursor)

      this.keyReader.start()
      this.keyReader.onKey((str, key) => {
        if (!key) return

        if (key.ctrl && key.name === "c" || key.name === "escape") {
          this.cleanup()
          resolve(false)
          return
        }

        if (key.name === "left" || key.name === "right" || key.name === "tab") {
          this.selected = !this.selected
          this.render()
          return
        }

        if (key.name === "return") {
          this.cleanup()
          resolve(this.selected)
        }

        if (str === "y" || str === "Y") {
          this.cleanup()
          resolve(true)
        }

        if (str === "n" || str === "N") {
          this.cleanup()
          resolve(false)
        }
      })

      this.render()
    })
  }

  cleanup() {
    this.keyReader.stop()
    write(ansi.showCursor)
  }

  render() {
    write(ansi.clear)
    const { width, height } = this.size

    const boxWidth = Math.min(50, width - 4)
    const boxHeight = 7
    const startX = Math.floor((width - boxWidth) / 2)
    const startY = Math.floor((height - boxHeight) / 2)

    writeAt(startX, startY, `${theme.border}${chars.topLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.topRight}${ansi.reset}`)

    for (let i = 1; i < boxHeight - 1; i++) {
      writeAt(startX, startY + i, `${theme.border}${chars.vertical}${ansi.reset}${" ".repeat(boxWidth - 2)}${theme.border}${chars.vertical}${ansi.reset}`)
    }

    writeAt(startX, startY + boxHeight - 1, `${theme.border}${chars.bottomLeft}${chars.horizontal.repeat(boxWidth - 2)}${chars.bottomRight}${ansi.reset}`)

    writeAt(startX + 2, startY + 2, `${theme.text}${this.message}${ansi.reset}`)

    const noStyle = !this.selected ? `${theme.bgHighlight}${theme.text}${ansi.bold}` : `${theme.muted}`
    const yesStyle = this.selected ? `${theme.bgHighlight}${theme.success}${ansi.bold}` : `${theme.muted}`

    writeAt(startX + 2, startY + 4, `${noStyle} ${this.cancelLabel} ${ansi.reset}  ${yesStyle} ${this.confirmLabel} ${ansi.reset}`)
  }
}
