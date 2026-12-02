import { describe, expect, it } from 'vitest'
import { createPingPongMatch } from '../src/sports/pingpong/match'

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
