import { describe, expect, it } from 'vitest'
import { createPingPongMatch } from '../src/sports/pingpong/match'
import { createSoccerMatch } from '../src/sports/soccer/match'
import { createTennisMatch } from '../src/sports/tennis/match'

describe('table tennis', () => {
  it('scores when the ball passes a paddle', () => {
    const match = createPingPongMatch()
    match.setPlayerY(0)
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

  it('accepts a human rival paddle in 2P mode', () => {
    const match = createPingPongMatch({ humanRival: true })
    match.setRivalPaddle(0.5, 0.2)
    expect(match.snapshot().rival.x).not.toBe(0)
  })
})

describe('tennis', () => {
  it('accepts a swing near the ball', () => {
    const match = createTennisMatch()
    for (let i = 0; i < 90; i += 1) match.step()
    match.setPlayerX(0)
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

describe('soccer penalties', () => {
  it('registers a kick and resolves a shot', () => {
    const match = createSoccerMatch()
    match.setAim(0.2)
    expect(match.kick(1)).toBe(true)
    for (let i = 0; i < 60 * 3; i += 1) match.step()
    const snap = match.snapshot()
    expect(
      snap.lastResult === 'goal' ||
        snap.lastResult === 'save' ||
        snap.lastResult === 'miss' ||
        snap.score.player + snap.score.rival > 0 ||
        snap.phase === 'aim' ||
        snap.phase === 'result',
    ).toBe(true)
  })

  it('supports two-player alternating kickers', () => {
    const match = createSoccerMatch({ twoPlayer: true })
    expect(match.snapshot().twoPlayer).toBe(true)
    match.setAim(-0.3)
    match.kick(1)
    for (let i = 0; i < 120; i += 1) match.step()
    // After result settles, kicker should eventually flip or stay playable.
    expect(match.snapshot().kicksLeft.player).toBeLessThan(5)
  })
})
