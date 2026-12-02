import { clamp } from '../motion/types'
import type { Launch, Sport } from '../motion/types'

export function createKeyboard(sport: Sport) {
  let x = 0
  let y = 0
  let spin = 0
  let heldAt: number | null = null

  function preview(now: number): Launch {
    const power = heldAt === null ? 0 : clamp(0.30 + (now - heldAt) / 1150)
    return sport === 'archery'
      ? { sport, aim: { x, y }, power }
      : { sport, laneX: x * 0.43, headingRad: x * 0.076 + y * 0.032, power, spin }
  }

  return {
    preview,
    hasCharge: () => heldAt !== null,
    move(key: string) {
      if (sport === 'bowling' && key === 'KeyA') spin = clamp(spin - 0.125, -1, 1)
      if (sport === 'bowling' && key === 'KeyD') spin = clamp(spin + 0.125, -1, 1)
      if (key === 'ArrowLeft') x = clamp(x - 0.061, -1, 1)
      if (key === 'ArrowRight') x = clamp(x + 0.061, -1, 1)
      if (key === 'ArrowDown') y = clamp(y - 0.068, -1, 1)
      if (key === 'ArrowUp') y = clamp(y + 0.068, -1, 1)
    },
    press(now: number) { heldAt ??= now },
    release(now: number) {
      if (heldAt === null) return null
      const launch = preview(now)
      heldAt = null
      return launch
    },
    reset() { heldAt = null },
  }
}
