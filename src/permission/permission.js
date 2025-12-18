/**
 * Permission system for tools
 * Supports: ask, allow, deny modes
 */

import * as fs from "fs"
import * as path from "path"
import * as os from "os"

const CONFIG_DIR = path.join(os.homedir(), ".agenode")
const PERMISSION_FILE = path.join(CONFIG_DIR, "permissions.json")

// Permission states per session
const pending = new Map()    // sessionID -> { permissionID -> { info, resolve, reject } }
const approved = new Map()   // sessionID -> Set<pattern>

// Dangerous shell commands that always require confirmation
const DANGEROUS_COMMANDS = [
  "rm", "rmdir", "del",           // Delete
  "mv", "move", "rename",         // Move/rename
  "chmod", "chown", "chgrp",      // Permissions
  "sudo", "su", "doas",           // Privilege escalation
  "dd", "mkfs", "fdisk", "parted", // Disk operations
  "kill", "killall", "pkill",     // Process killing
  "shutdown", "reboot", "halt",   // System control
  "curl", "wget",                 // Network (with pipes)
  ">", ">>",                      // Redirects that overwrite
  "truncate",                     // Truncate files
  "shred",                        // Secure delete
  ":(){ :|:& };:",                // Fork bomb
]

// Patterns that make commands more dangerous
const DANGEROUS_PATTERNS = [
  /rm\s+(-[rf]+\s+)*[\/~]/, // rm with paths starting from root or home
  /rm\s+-rf?\s/,             // rm -r or rm -rf
  />\s*\/dev\//,             // Write to devices
  /\|\s*sh/,                 // Piping to shell
  /\|\s*bash/,               // Piping to bash
  /eval\s/,                  // eval command
  /`.*`/,                    // Command substitution
  /\$\(.*\)/,                // Command substitution
  /;\s*rm/,                  // Chained rm
  /&&\s*rm/,                 // Chained rm
]

// Permission config per tool type
const defaultConfig = {
  bash: "ask",           // ask, allow, deny
  bash_dangerous: "ask", // Always ask for dangerous commands
  edit: "allow",
  write: "allow",
  webfetch: "ask",
  websearch: "allow",
  patch: "ask",
}

let config = { ...defaultConfig }

// Load saved permissions
function loadPermissions() {
  try {
    if (fs.existsSync(PERMISSION_FILE)) {
      const data = fs.readFileSync(PERMISSION_FILE, "utf-8")
      const saved = JSON.parse(data)
      config = { ...defaultConfig, ...saved }
    }
  } catch {
    config = { ...defaultConfig }
  }
}

// Save permissions
function savePermissions() {
  try {
    if (!fs.existsSync(CONFIG_DIR)) {
      fs.mkdirSync(CONFIG_DIR, { recursive: true })
    }
    fs.writeFileSync(PERMISSION_FILE, JSON.stringify(config, null, 2))
  } catch {}
}

// Initialize
loadPermissions()

export function configure(toolType, mode) {
  if (["ask", "allow", "deny"].includes(mode)) {
    config[toolType] = mode
    savePermissions()
  }
}

export function getConfig() {
  return { ...config }
}

export function setAllPermissions(mode) {
  for (const key of Object.keys(config)) {
    config[key] = mode
  }
  savePermissions()
}

export function resetPermissions() {
  config = { ...defaultConfig }
  savePermissions()
}

/**
 * Check if a command is dangerous
 */
export function isDangerousCommand(command) {
  if (!command) return false
  
  const cmd = command.trim().toLowerCase()
  
  // Check for dangerous commands at start
  for (const dangerous of DANGEROUS_COMMANDS) {
    if (cmd.startsWith(dangerous + " ") || cmd === dangerous) {
      return true
    }
    // Check if dangerous command appears after pipe or semicolon
    if (cmd.includes("| " + dangerous) || cmd.includes("; " + dangerous) || cmd.includes("&& " + dangerous)) {
      return true
    }
  }
  
  // Check dangerous patterns
  for (const pattern of DANGEROUS_PATTERNS) {
    if (pattern.test(command)) {
      return true
    }
  }
  
  return false
}

/**
 * Get danger level description
 */
export function getDangerReason(command) {
  const cmd = command.trim().toLowerCase()
  
  if (cmd.startsWith("rm ") || cmd.includes("| rm") || cmd.includes("; rm")) {
    if (/rm\s+-rf?\s/.test(cmd)) return "Recursive delete (rm -rf)"
    return "Delete files (rm)"
  }
  if (cmd.startsWith("sudo ") || cmd.startsWith("su ")) return "Elevated privileges"
  if (cmd.startsWith("mv ") || cmd.startsWith("move ")) return "Move/rename files"
  if (cmd.startsWith("chmod ") || cmd.startsWith("chown ")) return "Change permissions"
  if (cmd.startsWith("dd ")) return "Low-level disk operation"
  if (cmd.startsWith("kill") || cmd.startsWith("pkill")) return "Kill processes"
  if (/\|\s*(sh|bash)/.test(cmd)) return "Piping to shell"
  if (cmd.includes(">")) return "File overwrite/redirect"
  if (cmd.startsWith("curl ") || cmd.startsWith("wget ")) return "Network download"
  
  return "Potentially dangerous operation"
}

/**
 * Check if permission is needed for a tool
 * Returns: "allow" | "deny" | "ask"
 */
export function check(toolType, sessionID, pattern = null) {
  const mode = config[toolType] || "allow"
  
  if (mode === "allow") return "allow"
  if (mode === "deny") return "deny"
  
  // Check if already approved for this session
  const sessionApproved = approved.get(sessionID)
  if (sessionApproved) {
    if (pattern === null && sessionApproved.has(toolType)) {
      return "allow"
    }
    if (pattern && sessionApproved.has(pattern)) {
      return "allow"
    }
  }
  
  return "ask"
}

/**
 * Request permission (creates a pending request)
 * Returns a promise that resolves when approved or rejects when denied
 */
export async function ask(opts) {
  const { type, sessionID, title, pattern = null, metadata = {}, onAsk } = opts
  
  const mode = check(type, sessionID, pattern)
  if (mode === "allow") return true
  if (mode === "deny") throw new PermissionDeniedError(type, title)
  
  const permissionID = `perm_${Date.now()}_${Math.random().toString(36).slice(2)}`
  
  const info = {
    id: permissionID,
    type,
    pattern,
    sessionID,
    title,
    metadata,
    createdAt: Date.now(),
  }
  
  if (!pending.has(sessionID)) {
    pending.set(sessionID, new Map())
  }
  
  return new Promise((resolve, reject) => {
    pending.get(sessionID).set(permissionID, { info, resolve, reject })
    
    // Notify UI about pending permission
    if (onAsk) {
      onAsk(info)
    }
  })
}

/**
 * Respond to a permission request
 * @param {string} sessionID 
 * @param {string} permissionID 
 * @param {"once"|"always"|"deny"} response 
 */
export function respond(sessionID, permissionID, response) {
  const sessionPending = pending.get(sessionID)
  if (!sessionPending) return false
  
  const request = sessionPending.get(permissionID)
  if (!request) return false
  
  sessionPending.delete(permissionID)
  
  if (response === "deny") {
    request.reject(new PermissionDeniedError(request.info.type, request.info.title))
    return true
  }
  
  if (response === "always") {
    if (!approved.has(sessionID)) {
      approved.set(sessionID, new Set())
    }
    const pattern = request.info.pattern || request.info.type
    approved.get(sessionID).add(pattern)
    
    // Auto-approve similar pending requests
    for (const [id, req] of sessionPending) {
      const p = req.info.pattern || req.info.type
      if (approved.get(sessionID).has(p)) {
        sessionPending.delete(id)
        req.resolve(true)
      }
    }
  }
  
  request.resolve(true)
  return true
}

/**
 * Get all pending permissions for a session
 */
export function getPending(sessionID) {
  const sessionPending = pending.get(sessionID)
  if (!sessionPending) return []
  return Array.from(sessionPending.values()).map(p => p.info)
}

/**
 * Clear all permissions for a session
 */
export function clear(sessionID) {
  const sessionPending = pending.get(sessionID)
  if (sessionPending) {
    for (const req of sessionPending.values()) {
      req.reject(new PermissionDeniedError(req.info.type, "Session cleared"))
    }
  }
  pending.delete(sessionID)
  approved.delete(sessionID)
}

export class PermissionDeniedError extends Error {
  constructor(type, title) {
    super(`Permission denied: ${title}`)
    this.name = "PermissionDeniedError"
    this.type = type
    this.title = title
  }
}

export default {
  configure,
  getConfig,
  setAllPermissions,
  resetPermissions,
  isDangerousCommand,
  getDangerReason,
  check,
  ask,
  respond,
  getPending,
  clear,
  PermissionDeniedError,
  DANGEROUS_COMMANDS,
}
