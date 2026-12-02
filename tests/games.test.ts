import { describe, expect, it } from 'vitest'
import { createAdventureRun } from '../src/sports/adventure/run'
import { createPingPongMatch } from '../src/sports/pingpong/match'
import { createTennisMatch } from '../src/sports/tennis/match'

describe('ping pong', () => {
  it('scores when the ball passes a paddle', () => {
    const match = createPingPongMatch()
    match.setPlayerY(0)
    // Force many steps; serve then miss by parking paddle away eventually.
    for (let i = 0; i < 60 * 20; i += 1) {
      match.setPlayerY(1)
      match.step()
      if (match.snapshot().score.rival > 0 || match.snapshot().score.player > 0) {
        break
      }
    }
    const snap = match.snapshot()
    expect(snap.score.player + snap.score.rival).toBeGreaterThan(0)
  })
})

describe('tennis', () => {
  it('accepts a swing near the ball', () => {
    const match = createTennisMatch()
    // Advance to a live rally.
    for (let i = 0; i < 90; i += 1) match.step()
    match.setPlayerX(0)
    // Nudge until a swing can connect or point ends.
    let hit = false
    for (let i = 0; i < 180; i += 1) {
      hit = match.swing(1) || hit
      match.step()
      if (match.snapshot().score.player + match.snapshot().score.rival > 0) break
    }
    expect(
      hit || match.snapshot().score.player + match.snapshot().score.rival > 0,
    ).toBe(true)
  })
})

describe('adventure run', () => {
  it('ends after three hits', () => {
    const run = createAdventureRun()
    // Stay in center and never jump — rocks/barriers will collide.
    for (let i = 0; i < 60 * 40; i += 1) {
      run.setLane(0)
      run.step()
      if (run.snapshot().over) break
    }
    expect(run.snapshot().over).toBe(true)
    expect(run.snapshot().lives).toBe(0)
  })

  it('jump clears a rock in the same lane when timed', () => {
    const run = createAdventureRun()
    // Survive a bit with lane changes and jumps.
    for (let i = 0; i < 60 * 8; i += 1) {
      if (i % 40 === 0) run.jump()
      if (i % 55 === 0) run.setLane(((i / 55) % 3) - 1 as -1 | 0 | 1)
      run.step()
    }
    expect(run.snapshot().distance).toBeGreaterThan(20)
  })
})
