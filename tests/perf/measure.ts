/**
 * Measures what PulseDesk costs while it runs in the tray (Windows only). Usage:
 *   node --experimental-strip-types tests/perf/measure.ts
 * Set PULSEDESK_EXE to measure a packaged build. Plays a quiet groove for about 25 seconds.
 */
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { BUILTIN_PROFILES } from '../../src/shared/settings.ts'
import { launch } from '../e2e/harness.ts'

const SECONDS = 6
const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000))

function writeGroove(file: string) {
  const rate = 48000
  const samples = rate * 2
  const wav = Buffer.alloc(44 + samples * 2)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + samples * 2, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i++) {
    const t = i / rate
    const kick = Math.sin(2 * Math.PI * 55 * t) * Math.exp(-(t % 0.5) * 9)
    const lead = Math.sign(Math.sin(2 * Math.PI * 440 * t)) * Math.exp(-(t % 0.25) * 8)
    wav.writeInt16LE(Math.round((kick * 0.06 + lead * 0.012) * 32767), 44 + i * 2)
  }
  fs.writeFileSync(file, wav)
}

const powershell = (script: string) =>
  execFileSync('powershell', ['-NoProfile', '-c', script], { encoding: 'utf8' })

const layer = process.argv[2] === 'desktop' ? 'desktop' : 'top'
const s = await launch({ settings: { layer } })
const pids: number[] = []
const refreshPids = async () => {
  const metrics = await s.app.evaluate(({ app }) => app.getAppMetrics().map((m) => m.pid))
  pids.splice(0, pids.length, ...metrics)
}
const cpuSeconds = () =>
  Number(
    powershell(
      `((Get-Process -Id ${pids.join(',')} -EA SilentlyContinue | % { $_.TotalProcessorTime.TotalMilliseconds }) | Measure-Object -Sum).Sum.ToString([cultureinfo]::InvariantCulture)`,
    ),
  ) / 1000
/** Task Manager's figures: private working set, and the busiest GPU engine (mean of four samples). */
const memoryAndGpu = () =>
  powershell(
    `$ids = ${pids.join(',')};
     $ws = (Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | ? { $ids -contains $_.IDProcess } | Measure-Object WorkingSetPrivate -Sum).Sum / 1MB;
     $gpu = 1..4 | % { Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | ? { $_.Name -match '^pid_(\\d+)_' -and $ids -contains [int]$Matches[1] } | Group-Object { $_.Name -replace '^pid_\\d+_' } | % { ($_.Group | Measure-Object UtilizationPercentage -Sum).Sum } | Measure-Object -Maximum | % Maximum; Start-Sleep -m 300 } | Measure-Object -Average;
     "$([int]$ws) $([int]$gpu.Average)"`,
  )
    .trim()
    .split(' ')
    .map(Number)

async function measure(label: string) {
  await wait(3)
  await refreshPids()
  const t0 = performance.now()
  const before = cpuSeconds()
  await wait(SECONDS)
  const after = cpuSeconds()
  const elapsed = (performance.now() - t0) / 1000
  const [memory, gpu] = memoryAndGpu()
  const cpu = ((after - before) / elapsed / os.cpus().length) * 100
  console.log(`${label.padEnd(30)} CPU ${cpu.toFixed(1)}%  GPU ${gpu}%  RAM ${memory} MB`)
}

const groove = path.join(s.profileDir, 'groove.wav')
writeGroove(groove)
await measure('Panel open, silence')
await s.app.evaluate(({ BrowserWindow }) =>
  BrowserWindow.getAllWindows()
    .find((w) => w.webContents.getURL().includes('/panel.html'))!
    .close(),
)
await wait(3)
await measure('Tray, silence')
const player = spawn('powershell', [
  '-NoProfile',
  '-c',
  `$p = New-Object Media.SoundPlayer '${groove}'; $p.PlayLooping(); Start-Sleep 60`,
])
for (const profile of [BUILTIN_PROFILES[0], BUILTIN_PROFILES[3]]) {
  const overlay = await s.window('overlay')
  // The main process does not echo settings to their sender, so reload to pick the scene up.
  await overlay.evaluate((scene) => window.pulse.updateSettings({ scene }), profile.scene)
  await overlay.reload()
  await measure(`Tray, music, ${profile.name}`)
}
player.kill()
await s.close()
