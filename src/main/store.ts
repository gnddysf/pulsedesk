import fs from 'node:fs'
import { sanitizeSettings, type Settings } from '../shared/settings.ts'

const SAVE_DELAY_MS = 400

/** Settings in a single JSON file, written atomically and never silently discarded. */
export class SettingsStore {
  private value: Settings
  private timer: NodeJS.Timeout | null = null

  constructor(private readonly file: string) {
    this.value = this.load()
  }

  private load(): Settings {
    let json: string
    try {
      json = fs.readFileSync(this.file, 'utf8')
    } catch {
      return sanitizeSettings(null) // First launch.
    }
    try {
      return sanitizeSettings(JSON.parse(json))
    } catch {
      // Keep the unreadable file so the user's profiles can still be recovered by hand.
      const backup = `${this.file}.corrupt`
      fs.copyFileSync(this.file, backup)
      console.error(`Settings file was unreadable; a copy was kept at ${backup}`)
      return sanitizeSettings(null)
    }
  }

  get(): Settings {
    return this.value
  }

  update(patch: unknown): Settings {
    this.value = sanitizeSettings({ ...this.value, ...(patch as object) })
    this.timer ??= setTimeout(() => this.flush(), SAVE_DELAY_MS)
    return this.value
  }

  flush() {
    if (!this.timer) return
    clearTimeout(this.timer)
    this.timer = null
    const temp = `${this.file}.tmp`
    try {
      fs.writeFileSync(temp, JSON.stringify(this.value, null, 2))
      fs.renameSync(temp, this.file)
    } catch (error) {
      console.error('Could not save settings:', error)
    }
  }
}
