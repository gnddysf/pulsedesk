export const HIDDEN_FLAG = '--hidden'
/** Wayland does not let apps position or raise overlays, so run through XWayland. */
const X11_FLAG = '--ozone-platform=x11'

/** Freedesktop autostart entry. Kept free of Electron imports so it can be unit tested. */
export function desktopEntry(exec: string): string {
  const quoted = `"${exec.replace(/(["\\`$])/g, '\\$1')}"`
  return `[Desktop Entry]\nType=Application\nName=PulseDesk\nExec=${quoted} ${X11_FLAG} ${HIDDEN_FLAG}\nTerminal=false\n`
}
