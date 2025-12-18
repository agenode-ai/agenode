import * as fs from "fs"
import * as path from "path"
import * as os from "os"

const CONFIG_DIR = path.join(os.homedir(), ".agenode")
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json")

const DEFAULT_CONFIG = {
  providers: [],
  activeProvider: null,
  activeModel: null,
  mcpServers: {},
}

export function ensureConfigDir() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true })
  }
}

export function loadConfig() {
  ensureConfigDir()
  
  if (!fs.existsSync(CONFIG_FILE)) {
    return { ...DEFAULT_CONFIG }
  }
  
  try {
    const data = fs.readFileSync(CONFIG_FILE, "utf-8")
    return { ...DEFAULT_CONFIG, ...JSON.parse(data) }
  } catch {
    return { ...DEFAULT_CONFIG }
  }
}

export function saveConfig(config) {
  ensureConfigDir()
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2))
}

export function isFirstRun() {
  const config = loadConfig()
  return config.providers.length === 0
}

export function addProvider(provider) {
  const config = loadConfig()
  
  const existing = config.providers.findIndex(p => p.id === provider.id)
  if (existing >= 0) {
    config.providers[existing] = provider
  } else {
    config.providers.push(provider)
  }
  
  if (!config.activeProvider && config.providers.length > 0) {
    config.activeProvider = config.providers[0].id
    config.activeModel = config.providers[0].models[0]
  }
  
  saveConfig(config)
  return config
}

export function removeProvider(providerId) {
  const config = loadConfig()
  config.providers = config.providers.filter(p => p.id !== providerId)
  
  if (config.activeProvider === providerId) {
    config.activeProvider = config.providers[0]?.id || null
    config.activeModel = config.providers[0]?.models[0] || null
  }
  
  saveConfig(config)
  return config
}

export function setActiveProvider(providerId, model) {
  const config = loadConfig()
  const provider = config.providers.find(p => p.id === providerId)
  
  if (provider) {
    config.activeProvider = providerId
    config.activeModel = model || provider.models[0]
    saveConfig(config)
  }
  
  return config
}

export function getActiveProvider() {
  const config = loadConfig()
  
  if (!config.activeProvider) return null
  
  const provider = config.providers.find(p => p.id === config.activeProvider)
  if (!provider) return null
  
  return {
    ...provider,
    model: config.activeModel || provider.models[0],
  }
}

export function listConfiguredProviders() {
  const config = loadConfig()
  return config.providers.map(p => ({
    ...p,
    active: p.id === config.activeProvider,
  }))
}

export function createProvider(type, name, url, models, token = null) {
  return {
    id: name.toLowerCase().replace(/\s+/g, "-"),
    name,
    type,
    baseUrl: url,
    models: models.split(",").map(m => m.trim()).filter(Boolean),
    token: token || null,
  }
}

export function addMcpServer(name, command, args = [], env = {}) {
  const config = loadConfig()
  
  config.mcpServers[name] = {
    command,
    args,
    env,
  }
  
  saveConfig(config)
  return config
}

export function removeMcpServer(name) {
  const config = loadConfig()
  delete config.mcpServers[name]
  saveConfig(config)
  return config
}

export function listMcpServers() {
  const config = loadConfig()
  return config.mcpServers || {}
}

export function getMcpServer(name) {
  const config = loadConfig()
  return config.mcpServers?.[name] || null
}

export function importMcpServersFromJson(jsonString) {
  const config = loadConfig()
  
  try {
    const imported = JSON.parse(jsonString)
    
    if (imported.mcpServers && typeof imported.mcpServers === "object") {
      config.mcpServers = { ...config.mcpServers, ...imported.mcpServers }
    } else if (typeof imported === "object" && !Array.isArray(imported)) {
      for (const [name, server] of Object.entries(imported)) {
        if (server.command) {
          config.mcpServers[name] = {
            command: server.command,
            args: server.args || [],
            env: server.env || {},
          }
        }
      }
    }
    
    saveConfig(config)
    return { success: true, servers: Object.keys(config.mcpServers) }
  } catch (e) {
    return { success: false, error: e.message }
  }
}
