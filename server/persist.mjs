import fs from 'node:fs'
import path from 'node:path'

/**
 * Small atomic JSON store. It is deliberately dependency-free: this app keeps
 * a single JSON file per data type and writes through a temporary file so a
 * crash cannot leave a half-written document behind.
 */
export function createJsonStore({ fileName, fallback, version = 1, delay = 250 }) {
  let data = null
  let timer = null

  function filePath() {
    return path.join(process.env.DATA_DIR || path.join(process.cwd(), 'data'), fileName)
  }

  function load() {
    if (data) return data
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath(), 'utf8'))
      data = parsed && typeof parsed === 'object' ? parsed : fallback()
    } catch {
      data = fallback()
    }
    return data
  }

  function flush() {
    if (!data) return
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }

    const target = filePath()
    const temp = `${target}.${process.pid}.tmp`
    try {
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(temp, JSON.stringify({ version, ...data }, null, 2), 'utf8')
      fs.renameSync(temp, target)
    } catch (error) {
      console.error(`[store] could not save ${fileName}:`, error.message)
      try {
        fs.rmSync(temp, { force: true })
      } catch {
        // Best effort cleanup only.
      }
    }
  }

  function scheduleSave() {
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(flush, delay)
    timer.unref?.()
  }

  return {
    get: load,
    flush,
    save: scheduleSave,
    mutate(callback) {
      const result = callback(load())
      scheduleSave()
      return result
    },
  }
}
