/**
 * Revert system
 * - Undo file changes made during a session
 * - Support for selective revert (specific files or all)
 * - Snapshot-based restoration
 */

import * as fs from "fs"
import * as path from "path"
import { getHistory, undoLastChange, clearSession as clearTracking } from "../file/tracking.js"

// Snapshots for full revert capability
const snapshots = new Map()  // sessionID -> { id, files: { filepath -> content } }

/**
 * Create a snapshot of current file states
 */
export function createSnapshot(sessionID, filepaths = []) {
  const id = `snap_${Date.now()}_${Math.random().toString(36).slice(2)}`
  
  const files = new Map()
  
  for (const filepath of filepaths) {
    try {
      if (fs.existsSync(filepath)) {
        files.set(filepath, fs.readFileSync(filepath, "utf-8"))
      } else {
        files.set(filepath, null) // File doesn't exist
      }
    } catch {
      files.set(filepath, null)
    }
  }
  
  const snapshot = { id, files, createdAt: Date.now() }
  
  if (!snapshots.has(sessionID)) {
    snapshots.set(sessionID, [])
  }
  snapshots.get(sessionID).push(snapshot)
  
  return snapshot
}

/**
 * Get all snapshots for a session
 */
export function getSnapshots(sessionID) {
  return snapshots.get(sessionID) || []
}

/**
 * Restore files from a snapshot
 */
export function restoreSnapshot(sessionID, snapshotID) {
  const sessionSnapshots = snapshots.get(sessionID)
  if (!sessionSnapshots) return { success: false, error: "No snapshots found" }
  
  const snapshot = sessionSnapshots.find(s => s.id === snapshotID)
  if (!snapshot) return { success: false, error: "Snapshot not found" }
  
  const restored = []
  const errors = []
  
  for (const [filepath, content] of snapshot.files) {
    try {
      if (content === null) {
        // File should not exist
        if (fs.existsSync(filepath)) {
          fs.unlinkSync(filepath)
          restored.push({ filepath, action: "deleted" })
        }
      } else {
        // Restore content
        const dir = path.dirname(filepath)
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true })
        }
        fs.writeFileSync(filepath, content)
        restored.push({ filepath, action: "restored" })
      }
    } catch (err) {
      errors.push({ filepath, error: err.message })
    }
  }
  
  return { success: errors.length === 0, restored, errors }
}

/**
 * Undo the last change to a specific file
 */
export function undoFile(sessionID, filepath) {
  const change = undoLastChange(sessionID, filepath)
  
  if (!change) {
    return { success: false, error: "No changes found for file" }
  }
  
  return { 
    success: true, 
    filepath,
    action: change.oldContent === null ? "deleted" : "restored",
  }
}

/**
 * Undo all changes in a session
 */
export function undoAll(sessionID) {
  const history = getHistory(sessionID)
  
  if (history.length === 0) {
    return { success: false, error: "No changes to undo" }
  }
  
  const results = []
  const errors = []
  
  // Process in reverse order (newest first)
  const uniqueFiles = new Map()
  for (const change of [...history].reverse()) {
    if (!uniqueFiles.has(change.filepath)) {
      uniqueFiles.set(change.filepath, change)
    }
  }
  
  for (const [filepath, change] of uniqueFiles) {
    try {
      if (change.oldContent === null) {
        // File was created, delete it
        if (fs.existsSync(filepath)) {
          fs.unlinkSync(filepath)
          results.push({ filepath, action: "deleted" })
        }
      } else {
        // Restore original content
        const dir = path.dirname(filepath)
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true })
        }
        fs.writeFileSync(filepath, change.oldContent)
        results.push({ filepath, action: "restored" })
      }
    } catch (err) {
      errors.push({ filepath, error: err.message })
    }
  }
  
  // Clear tracking for this session
  clearTracking(sessionID)
  
  return { 
    success: errors.length === 0, 
    reverted: results, 
    errors,
    count: results.length,
  }
}

/**
 * Get revert preview (what would be reverted)
 */
export function getRevertPreview(sessionID) {
  const history = getHistory(sessionID)
  
  const files = new Map()
  
  for (const change of history) {
    if (!files.has(change.filepath)) {
      files.set(change.filepath, {
        filepath: change.filepath,
        changes: 0,
        wouldDelete: false,
        wouldRestore: false,
      })
    }
    
    const file = files.get(change.filepath)
    file.changes++
    
    if (change.oldContent === null) {
      file.wouldDelete = true
    } else {
      file.wouldRestore = true
    }
  }
  
  return Array.from(files.values())
}

/**
 * Create diff between original and current state
 */
export function getDiff(sessionID, filepath) {
  const history = getHistory(sessionID)
  const changes = history.filter(c => c.filepath === filepath)
  
  if (changes.length === 0) return null
  
  const first = changes[0]
  const last = changes[changes.length - 1]
  
  return {
    filepath,
    original: first.oldContent,
    current: last.newContent,
    changeCount: changes.length,
  }
}

/**
 * Get all diffs for a session
 */
export function getAllDiffs(sessionID) {
  const history = getHistory(sessionID)
  const files = new Set(history.map(c => c.filepath))
  
  const diffs = []
  for (const filepath of files) {
    const diff = getDiff(sessionID, filepath)
    if (diff) diffs.push(diff)
  }
  
  return diffs
}

/**
 * Clear snapshots for a session
 */
export function clearSnapshots(sessionID) {
  snapshots.delete(sessionID)
}

/**
 * Clear all revert data for a session
 */
export function clearSession(sessionID) {
  clearTracking(sessionID)
  clearSnapshots(sessionID)
}

export default {
  createSnapshot,
  getSnapshots,
  restoreSnapshot,
  undoFile,
  undoAll,
  getRevertPreview,
  getDiff,
  getAllDiffs,
  clearSnapshots,
  clearSession,
}
