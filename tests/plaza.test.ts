import { describe, expect, it } from 'vitest'
import { createBasketballMatch } from '../src/sports/basketball/match'
import { getDifficulty } from '../src/shared/difficulty'
import { createPingPongMatch } from '../src/sports/pingpong/match'

describe('difficulty profiles', () => {
  it('makes expert pitches faster than easy', () => {
    expect(getDifficulty('expert').pitchDuration).toBeLessThan(
      getDifficulty('easy').pitchDuration,
    )
    expect(getDifficulty('hard').aiSpeed).toBeGreaterThan(
      getDifficulty('easy').aiSpeed,
    )
  })
})

describe('basketball shooting', () => {
  it('releases a shot from set and resolves', () => {
    const match = createBasketballMatch({
      difficulty: 'normal',
      mode: 'classic',
    })
    for (let i = 0; i < 90 && match.snapshot().phase !== 'set'; i += 1) {
      match.step()
    }
    expect(match.snapshot().phase).toBe('set')
    expect(match.shoot(1)).toBe(true)
    expect(match.snapshot().phase).toBe('flying')
    for (let i = 0; i < 60 * 8; i += 1) match.step()
    const snap = match.snapshot()
    expect(['result', 'wait', 'set', 'over']).toContain(snap.phase)
  })

  it('off-center aim is more likely to miss cleanly', () => {
    let misses = 0
    for (let n = 0; n < 12; n += 1) {
      const match = createBasketballMatch({
        difficulty: 'normal',
        mode: 'classic',
      })
      for (let i = 0; i < 90 && match.snapshot().phase !== 'set'; i += 1) {
        match.step()
      }
      match.setAim(0.9)
      match.shoot(0.7)
      let resolved: boolean | null = null
      for (let i = 0; i < 60 * 8; i += 1) {
        match.step()
        const snap = match.snapshot()
        if (snap.phase === 'result' || snap.phase === 'over') {
          resolved = snap.lastMake
          break
        }
      }
      if (resolved === false) misses += 1
    }
    expect(misses).toBeGreaterThan(4)
  })
})

describe('main sports untouched wiring', () => {
  it('still constructs ping-pong matches from main', () => {
    const ping = createPingPongMatch()
    expect(ping.snapshot().score.player).toBe(0)
  })
})
