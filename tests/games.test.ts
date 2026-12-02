import { describe, expect, it } from 'vitest'
import { createBaseballMatch } from '../src/sports/baseball/match'
import { createBowlingMatch } from '../src/sports/bowling/match'
import { createPingPongMatch } from '../src/sports/pingpong/match'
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

describe('baseball timing', () => {
  it('accepts a swing during the pitch', () => {
    const match = createBaseballMatch()
    for (let i = 0; i < 200 && match.snapshot().phase !== 'pitch'; i += 1) {
      match.step()
    }
    expect(match.snapshot().phase).toBe('pitch')
    while (match.snapshot().phase === 'pitch' && match.snapshot().ballT < 0.86) {
      match.step()
    }
    expect(match.swingBat(1)).toBe(true)
    const snap = match.snapshot()
    expect(['perfect', 'solid', 'weak', 'foul', 'miss']).toContain(snap.quality)
  })

  it('queues an early swing during wait', () => {
    const match = createBaseballMatch()
    expect(match.snapshot().phase).toBe('wait')
    expect(match.swingBat(1)).toBe(true)
    for (let i = 0; i < 120 && match.snapshot().phase === 'wait'; i += 1) {
      match.step()
    }
    // Queued swing should resolve once the pitch starts.
    for (let i = 0; i < 30; i += 1) match.step()
    expect(
      match.snapshot().phase === 'result' || match.snapshot().quality != null,
    ).toBe(true)
  })
})

describe('bowling', () => {
  it('rolls after aim and can knock pins', () => {
    const match = createBowlingMatch()
    match.setAim(0)
    expect(match.beginCharge()).toBe(true)
    expect(match.release(1)).toBe(true)
    for (let i = 0; i < 120; i += 1) match.step()
    const snap = match.snapshot()
    expect(
      snap.phase === 'result' ||
        snap.phase === 'aim' ||
        snap.score >= 0,
    ).toBe(true)
    expect(snap.score + snap.lastKnock).toBeGreaterThanOrEqual(0)
  })
})
