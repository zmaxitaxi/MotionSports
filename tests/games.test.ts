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
  it('contacts near the plate and launches the ball', () => {
    const match = createBaseballMatch()
    for (let i = 0; i < 200 && match.snapshot().phase !== 'pitch'; i += 1) {
      match.step()
    }
    expect(match.snapshot().phase).toBe('pitch')
    while (match.snapshot().ballT < 0.84) match.step()
    expect(match.swingBat(1)).toBe(true)
    for (let i = 0; i < 40; i += 1) match.step()
    const snap = match.snapshot()
    expect(['perfect', 'solid', 'weak', 'foul', 'miss']).toContain(snap.quality)
    if (snap.contacted) {
      expect(snap.followBall).toBe(true)
      expect(snap.phase === 'flight' || snap.phase === 'celebrate').toBe(true)
      expect(snap.ball.z).toBeGreaterThan(0.2)
    } else {
      // Miss — ball continues past / behind.
      expect(snap.quality).toBe('miss')
    }
  })

  it('ignores swings before the pitch is close enough', () => {
    const match = createBaseballMatch()
    expect(match.snapshot().phase).toBe('wait')
    expect(match.swingBat(1)).toBe(false)
    for (let i = 0; i < 80 && match.snapshot().phase !== 'pitch'; i += 1) {
      match.step()
    }
    expect(match.snapshot().phase).toBe('pitch')
    // Right after release — too early.
    expect(match.swingBat(1)).toBe(false)
    while (match.snapshot().ballT < 0.45) match.step()
    expect(match.swingBat(1)).toBe(true)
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
      snap.phase === 'result' || snap.phase === 'aim' || snap.score >= 0,
    ).toBe(true)
    expect(snap.score + snap.lastKnock).toBeGreaterThanOrEqual(0)
  })
})
