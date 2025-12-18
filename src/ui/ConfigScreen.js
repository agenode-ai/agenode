import { ansi, theme, chars, write, writeAt, getTerminalSize, KeyReader } from "./tui.js"
import { Menu, Form, Confirm } from "./Menu.js"
import { 
  loadConfig, 
  saveConfig, 
  addProvider, 
  removeProvider, 
  setActiveProvider,
  listConfiguredProviders,
  createProvider,
  addMcpServer,
  removeMcpServer,
  listMcpServers,
  importMcpServersFromJson
} from "../config/config.js"

const LOGO = [
  "◆ agenode",
  "  setup",
]

export async function showFirstRun() {
  write(ansi.clear)
  write(ansi.hideCursor)
  
  const { width, height } = getTerminalSize()
  const centerY = Math.floor(height / 2) - 4
  
  writeAt(Math.floor((width - 20) / 2), centerY, `${theme.primary}${ansi.bold}◆ agenode${ansi.reset}`)
  writeAt(Math.floor((width - 20) / 2), centerY + 1, `${theme.muted}Welcome! Let's set up your first provider.${ansi.reset}`)
  
  await sleep(1500)
  
  return await addProviderFlow()
}

export async function showConfigMenu() {
  while (true) {
    const providers = listConfiguredProviders()
    
    const items = [
      { id: "add", label: "Add Provider" },
      { id: "select", label: "Select Active Provider" },
      { id: "manage", label: "Manage Providers" },
      { id: "mcp", label: "MCP Servers" },
      { id: "back", label: "Back to Chat" },
    ]
    
    const menu = new Menu({
      title: "Configuration",
      items,
    })
    
    const selected = await menu.show()
    
    if (!selected || selected.id === "back") {
      return
    }
    
    if (selected.id === "add") {
      await addProviderFlow()
    }
    
    if (selected.id === "select") {
      await selectProviderFlow()
    }
    
    if (selected.id === "manage") {
      await manageProvidersFlow()
    }
    
    if (selected.id === "mcp") {
      await mcpServersFlow()
    }
  }
}

async function addProviderFlow() {
  const typeMenu = new Menu({
    title: "Select Provider Type",
    items: [
      { id: "openai", label: "OpenAI Compatible" },
      { id: "google", label: "Google Gemini" },
    ],
  })
  
  const type = await typeMenu.show()
  if (!type) return null
  
  const defaults = type.id === "openai" 
    ? { url: "https://api.openai.com/v1", models: "gpt-4o,gpt-4o-mini" }
    : { url: "https://generativelanguage.googleapis.com/v1beta", models: "gemini-2.0-flash,gemini-2.5-pro" }
  
  const form = new Form({
    title: `Add ${type.label} Provider`,
    fields: [
      { name: "name", label: "Name", placeholder: "My Provider" },
      { name: "url", label: "Base URL", default: defaults.url },
      { name: "models", label: "Models (comma separated)", default: defaults.models },
      { name: "token", label: "API Token", password: true, placeholder: "(optional, or use env var)" },
    ],
  })
  
  const values = await form.show()
  if (!values) return null
  
  if (!values.name) {
    values.name = type.id === "openai" ? "OpenAI" : "Google"
  }
  
  const provider = createProvider(
    type.id,
    values.name,
    values.url,
    values.models,
    values.token || null
  )
  
  addProvider(provider)
  
  write(ansi.clear)
  const { width, height } = getTerminalSize()
  writeAt(Math.floor((width - 30) / 2), Math.floor(height / 2), `${theme.success}✓ Provider "${provider.name}" added!${ansi.reset}`)
  await sleep(1500)
  
  return provider
}

async function selectProviderFlow() {
  const providers = listConfiguredProviders()
  
  if (providers.length === 0) {
    write(ansi.clear)
    const { width, height } = getTerminalSize()
    writeAt(Math.floor((width - 30) / 2), Math.floor(height / 2), `${theme.warning}No providers configured.${ansi.reset}`)
    await sleep(1500)
    return
  }
  
  const items = providers.map(p => ({
    id: p.id,
    label: `${p.active ? "● " : "  "}${p.name} (${p.type})`,
    provider: p,
  }))
  
  const menu = new Menu({
    title: "Select Active Provider",
    items,
  })
  
  const selected = await menu.show()
  if (!selected) return
  
  const modelItems = selected.provider.models.map(m => ({ id: m, label: m }))
  
  const modelMenu = new Menu({
    title: `Select Model for ${selected.provider.name}`,
    items: modelItems,
  })
  
  const model = await modelMenu.show()
  if (!model) return
  
  setActiveProvider(selected.id, model.id)
  
  write(ansi.clear)
  const { width, height } = getTerminalSize()
  writeAt(Math.floor((width - 40) / 2), Math.floor(height / 2), `${theme.success}✓ Active: ${selected.provider.name} / ${model.id}${ansi.reset}`)
  await sleep(1500)
}

async function manageProvidersFlow() {
  while (true) {
    const providers = listConfiguredProviders()
    
    if (providers.length === 0) {
      write(ansi.clear)
      const { width, height } = getTerminalSize()
      writeAt(Math.floor((width - 30) / 2), Math.floor(height / 2), `${theme.warning}No providers to manage.${ansi.reset}`)
      await sleep(1500)
      return
    }
    
    const items = [
      ...providers.map(p => ({
        id: p.id,
        label: `${p.name} (${p.type}) - ${p.models.length} models`,
        provider: p,
      })),
      { id: "back", label: "Back" },
    ]
    
    const menu = new Menu({
      title: "Manage Providers",
      items,
    })
    
    const selected = await menu.show()
    if (!selected || selected.id === "back") return
    
    const actionMenu = new Menu({
      title: selected.provider.name,
      items: [
        { id: "edit", label: "Edit" },
        { id: "delete", label: "Delete" },
        { id: "back", label: "Back" },
      ],
    })
    
    const action = await actionMenu.show()
    if (!action || action.id === "back") continue
    
    if (action.id === "edit") {
      await editProviderFlow(selected.provider)
    }
    
    if (action.id === "delete") {
      const confirm = new Confirm({
        message: `Delete "${selected.provider.name}"?`,
        confirmLabel: "Delete",
        cancelLabel: "Cancel",
      })
      
      const confirmed = await confirm.show()
      if (confirmed) {
        removeProvider(selected.id)
        write(ansi.clear)
        const { width, height } = getTerminalSize()
        writeAt(Math.floor((width - 30) / 2), Math.floor(height / 2), `${theme.success}✓ Provider deleted.${ansi.reset}`)
        await sleep(1500)
      }
    }
  }
}

async function editProviderFlow(provider) {
  const form = new Form({
    title: `Edit ${provider.name}`,
    fields: [
      { name: "name", label: "Name", default: provider.name },
      { name: "url", label: "Base URL", default: provider.baseUrl },
      { name: "models", label: "Models", default: provider.models.join(", ") },
      { name: "token", label: "API Token", password: true, default: provider.token || "", placeholder: "(unchanged if empty)" },
    ],
  })
  
  const values = await form.show()
  if (!values) return
  
  const updated = createProvider(
    provider.type,
    values.name || provider.name,
    values.url,
    values.models,
    values.token || provider.token
  )
  
  updated.id = provider.id
  addProvider(updated)
  
  write(ansi.clear)
  const { width, height } = getTerminalSize()
  writeAt(Math.floor((width - 30) / 2), Math.floor(height / 2), `${theme.success}✓ Provider updated!${ansi.reset}`)
  await sleep(1500)
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function waitForKey() {
  return new Promise(resolve => {
    const reader = new KeyReader()
    reader.onKey(() => {
      reader.stop()
      resolve()
    })
    reader.start()
  })
}

async function mcpServersFlow() {
  while (true) {
    const servers = listMcpServers()
    const serverCount = Object.keys(servers).length
    
    const items = [
      { id: "add", label: "Add MCP Server" },
      { id: "import", label: "Import from JSON" },
      { id: "list", label: `Manage Servers (${serverCount})` },
      { id: "back", label: "Back" },
    ]
    
    const menu = new Menu({
      title: "MCP Servers",
      items,
    })
    
    const selected = await menu.show()
    if (!selected || selected.id === "back") return
    
    if (selected.id === "add") {
      await addMcpServerFlow()
      continue
    }
    
    if (selected.id === "import") {
      await importMcpServerFlow()
      continue
    }
    
    if (selected.id === "list") {
      await listMcpServersFlow()
      continue
    }
  }
}

async function listMcpServersFlow() {
  while (true) {
    const servers = listMcpServers()
    const serverNames = Object.keys(servers)
    
    if (serverNames.length === 0) {
      write(ansi.clear)
      const { width, height } = getTerminalSize()
      writeAt(Math.floor((width - 30) / 2), Math.floor(height / 2), `${theme.warning}No MCP servers configured.${ansi.reset}`)
      await sleep(1500)
      return
    }
    
    const items = [
      ...serverNames.map(name => ({
        id: name,
        label: `${name}`,
        server: servers[name],
      })),
      { id: "back", label: "Back" },
    ]
    
    const menu = new Menu({
      title: "MCP Servers List",
      items,
    })
    
    const selected = await menu.show()
    if (!selected || selected.id === "back") return
    
    await manageMcpServerFlow(selected.id, selected.server)
  }
}

async function addMcpServerFlow() {
  const form = new Form({
    title: "Add MCP Server",
    fields: [
      { name: "name", label: "Name", placeholder: "my-server" },
      { name: "command", label: "Command", placeholder: "npx or path to executable" },
      { name: "args", label: "Arguments (space separated)", placeholder: "-y @modelcontextprotocol/server" },
      { name: "env", label: "Environment (KEY=value, comma separated)", placeholder: "API_KEY=xxx, DEBUG=1" },
    ],
  })
  
  const values = await form.show()
  if (!values || !values.name || !values.command) return
  
  const args = values.args ? values.args.split(/\s+/).filter(Boolean) : []
  const env = {}
  
  if (values.env) {
    values.env.split(",").forEach(pair => {
      const [key, ...rest] = pair.trim().split("=")
      if (key && rest.length > 0) {
        env[key.trim()] = rest.join("=").trim()
      }
    })
  }
  
  addMcpServer(values.name, values.command, args, env)
  
  write(ansi.clear)
  const { width, height } = getTerminalSize()
  writeAt(Math.floor((width - 30) / 2), Math.floor(height / 2), `${theme.success}✓ MCP Server "${values.name}" added!${ansi.reset}`)
  await sleep(1500)
}

async function importMcpServerFlow() {
  const form = new Form({
    title: "Import MCP Servers from JSON",
    fields: [
      { name: "json", label: "Paste JSON", placeholder: '{"mcpServers": {...}}', multiline: true },
    ],
  })
  
  const values = await form.show()
  if (!values || !values.json) return
  
  const result = importMcpServersFromJson(values.json)
  
  write(ansi.clear)
  const { width, height } = getTerminalSize()
  
  if (result.success) {
    writeAt(Math.floor((width - 40) / 2), Math.floor(height / 2), `${theme.success}✓ Imported ${result.servers.length} servers!${ansi.reset}`)
  } else {
    writeAt(Math.floor((width - 40) / 2), Math.floor(height / 2), `${theme.error}✗ Error: ${result.error}${ansi.reset}`)
  }
  await sleep(1500)
}

async function manageMcpServerFlow(name, server) {
  const actionMenu = new Menu({
    title: `🔌 ${name}`,
    items: [
      { id: "view", label: "View Details" },
      { id: "edit", label: "Edit" },
      { id: "delete", label: "Delete" },
      { id: "back", label: "Back" },
    ],
  })
  
  const action = await actionMenu.show()
  if (!action || action.id === "back") return
  
  if (action.id === "view") {
    write(ansi.clear)
    const { width, height } = getTerminalSize()
    let y = Math.floor(height / 2) - 3
    
    writeAt(4, y++, `${theme.primary}${ansi.bold}${name}${ansi.reset}`)
    y++
    writeAt(4, y++, `${theme.muted}Command:${ansi.reset} ${server.command}`)
    writeAt(4, y++, `${theme.muted}Args:${ansi.reset} ${server.args?.join(" ") || "(none)"}`)
    writeAt(4, y++, `${theme.muted}Env:${ansi.reset} ${Object.entries(server.env || {}).map(([k,v]) => `${k}=${v}`).join(", ") || "(none)"}`)
    y++
    writeAt(4, y++, `${theme.muted}Press any key to continue...${ansi.reset}`)
    
    await waitForKey()
  }
  
  if (action.id === "edit") {
    const form = new Form({
      title: `Edit ${name}`,
      fields: [
        { name: "command", label: "Command", default: server.command },
        { name: "args", label: "Arguments (space separated)", default: server.args?.join(" ") || "" },
        { name: "env", label: "Environment (KEY=value, comma separated)", default: Object.entries(server.env || {}).map(([k,v]) => `${k}=${v}`).join(", ") },
      ],
    })
    
    const values = await form.show()
    if (!values) return
    
    const args = values.args ? values.args.split(/\s+/).filter(Boolean) : []
    const env = {}
    
    if (values.env) {
      values.env.split(",").forEach(pair => {
        const [key, ...rest] = pair.trim().split("=")
        if (key && rest.length > 0) {
          env[key.trim()] = rest.join("=").trim()
        }
      })
    }
    
    addMcpServer(name, values.command, args, env)
    
    write(ansi.clear)
    const { width, height } = getTerminalSize()
    writeAt(Math.floor((width - 30) / 2), Math.floor(height / 2), `${theme.success}✓ MCP Server updated!${ansi.reset}`)
    await sleep(1500)
  }
  
  if (action.id === "delete") {
    const confirm = new Confirm({
      message: `Delete MCP Server "${name}"?`,
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
    })
    
    const confirmed = await confirm.show()
    if (confirmed) {
      removeMcpServer(name)
      write(ansi.clear)
      const { width, height } = getTerminalSize()
      writeAt(Math.floor((width - 30) / 2), Math.floor(height / 2), `${theme.success}✓ MCP Server deleted.${ansi.reset}`)
      await sleep(1500)
    }
  }
}
