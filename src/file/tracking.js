import * as fs from "fs"
import * as path from "path"

/**
 * File tracking system
 * - Tracks when files were last read
 * - Prevents overwriting files that changed since last read
 * - Maintains file change history for revert
 */

// Per-session file read times
const readTimes = new Map()  // sessionID -> { filepath -> Date }

// File locks for concurrent write protection
const locks = new Map()  // filepath -> Promise

// File history for revert (per session)
const history = new Map()  // sessionID -> [{ filepath, oldContent, newContent, timestamp }]

const MAX_HISTORY = 50

/**
 * Mark a file as read
 */
export function markRead(sessionID, filepath) {
  if (!readTimes.has(sessionID)) {
    readTimes.set(sessionID, new Map())
  }
  readTimes.get(sessionID).set(filepath, new Date())
}

/**
 * Get last read time for a file
 */
export function getReadTime(sessionID, filepath) {
  return readTimes.get(sessionID)?.get(filepath)
}

/**
 * Assert file hasn't changed since last read
 * Throws if file was modified externally
 */
export async function assertNotModified(sessionID, filepath) {
  const lastRead = getReadTime(sessionID, filepath)
  
  if (!lastRead) {
    throw new FileNotReadError(filepath)
  }
  
  try {
    const stats = fs.statSync(filepath)
    if (stats.mtime.getTime() > lastRead.getTime()) {
      throw new FileModifiedError(filepath, stats.mtime, lastRead)
    }
  } catch (err) {
    if (err instanceof FileModifiedError || err instanceof FileNotReadError) {
      throw err
    }
    // File doesn't exist anymore - that's okay for new files
  }
}

/**
 * Execute a function with file lock
 * Prevents concurrent writes to the same file
 */
export async function withLock(filepath, fn) {
  const currentLock = locks.get(filepath) || Promise.resolve()
  
  let release
  const nextLock = new Promise(resolve => { release = resolve })
  
  locks.set(filepath, currentLock.then(() => nextLock))
  
  await currentLock
  
  try {
    return await fn()
  } finally {
    release()
    if (locks.get(filepath) === nextLock) {
      locks.delete(filepath)
    }
  }
}

/**
 * Record a file change for potential revert
 */
export function recordChange(sessionID, filepath, oldContent, newContent) {
  if (!history.has(sessionID)) {
    history.set(sessionID, [])
  }
  
  const sessionHistory = history.get(sessionID)
  
  sessionHistory.push({
    filepath,
    oldContent,
    newContent,
    timestamp: Date.now(),
  })
  
  // Keep history bounded
  if (sessionHistory.length > MAX_HISTORY) {
    sessionHistory.shift()
  }
  
  // Update read time after write
  markRead(sessionID, filepath)
}

/**
 * Get file change history for a session
 */
export function getHistory(sessionID) {
  return history.get(sessionID) || []
}

/**
 * Get the last change for a specific file
 */
export function getLastChange(sessionID, filepath) {
  const sessionHistory = history.get(sessionID) || []
  for (let i = sessionHistory.length - 1; i >= 0; i--) {
    if (sessionHistory[i].filepath === filepath) {
      return sessionHistory[i]
    }
  }
  return null
}

/**
 * Undo the last change to a file
 * Returns the change that was undone, or null
 */
export function undoLastChange(sessionID, filepath) {
  const sessionHistory = history.get(sessionID)
  if (!sessionHistory) return null
  
  for (let i = sessionHistory.length - 1; i >= 0; i--) {
    if (sessionHistory[i].filepath === filepath) {
      const change = sessionHistory[i]
      
      // Restore old content
      if (change.oldContent === null) {
        // File was created, delete it
        if (fs.existsSync(filepath)) {
          fs.unlinkSync(filepath)
        }
      } else {
        fs.writeFileSync(filepath, change.oldContent)
      }
      
      // Remove from history
      sessionHistory.splice(i, 1)
      
      // Update read time
      markRead(sessionID, filepath)
      
      return change
    }
  }
  
  return null
}

/**
 * Get summary of changes in session
 */
export function getSummary(sessionID) {
  const sessionHistory = history.get(sessionID) || []
  
  const files = new Map()
  let additions = 0
  let deletions = 0
  
  for (const change of sessionHistory) {
    files.set(change.filepath, true)
    
    const oldLines = (change.oldContent || "").split("\n").length
    const newLines = (change.newContent || "").split("\n").length
    
    if (newLines > oldLines) {
      additions += newLines - oldLines
    } else {
      deletions += oldLines - newLines
    }
  }
  
  return {
    files: files.size,
    changes: sessionHistory.length,
    additions,
    deletions,
  }
}

/**
 * Clear tracking for a session
 */
export function clearSession(sessionID) {
  readTimes.delete(sessionID)
  history.delete(sessionID)
}

/**
 * Clear all tracking
 */
export function clearAll() {
  readTimes.clear()
  history.clear()
  locks.clear()
}

export class FileNotReadError extends Error {
  constructor(filepath) {
    super(`You must read the file ${filepath} before modifying it. Use the read tool first.`)
    this.name = "FileNotReadError"
    this.filepath = filepath
  }
}

export class FileModifiedError extends Error {
  constructor(filepath, mtime, lastRead) {
    super(
      `File ${filepath} has been modified since it was last read.\n` +
      `Last modification: ${mtime.toISOString()}\n` +
      `Last read: ${lastRead.toISOString()}\n\n` +
      `Please read the file again before modifying it.`
    )
    this.name = "FileModifiedError"
    this.filepath = filepath
    this.mtime = mtime
    this.lastRead = lastRead
  }
}

export default {
  markRead,
  getReadTime,
  assertNotModified,
  withLock,
  recordChange,
  getHistory,
  getLastChange,
  undoLastChange,
  getSummary,
  clearSession,
  clearAll,
  FileNotReadError,
  FileModifiedError,
}
