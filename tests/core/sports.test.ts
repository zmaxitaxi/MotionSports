import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { arrowFlight, ringScore, TARGET } from '../../src/core/sports/archery/physics'
import { addDelivery, bowlingCard } from '../../src/core/sports/bowling/scoring'
import { BALL_START_Z, bowlingPathX, createBowlingWorld, GUTTER_CENTER_X, loadRapier } from '../../src/core/sports/bowling/physics'
import { createRound } from '../../src/core/app/round'
import { ScoreOverlay } from '../../src/core/visuals/ScoreOverlay'
import { personalBest, savePersonalBest } from '../../src/core/shared/records'
import { matchReducer, newMatch, standings } from '../../src/core/championship/match'
import type { Player, TurnScore } from '../../src/core/championship/match'

describe('ten-frame bowling score', () => {
  it('scores 300 for a perfect game of twelve strikes', () => {
    const rolls = Array(12).fill(10)
    const card = bowlingCard(rolls)
    expect(card.complete).toBe(true)
    expect(card.total).toBe(300)
    expect(card.frames).toHaveLength(10)
    expect(card.frames.slice(0, 9).every(({ marks }) => marks.join('') === 'X')).toBe(true)
    expect(card.frames[9].marks).toEqual(['X', 'X', 'X'])
    expect(() => addDelivery(rolls, 0)).toThrow(RangeError)
  })

  it('keeps a strike pending until the next two deliveries', () => {
    expect(bowlingCard([10, 7]).frames[0].score).toBeNull()
    expect(bowlingCard([10, 7, 3, 9, 0]).total).toBe(48)
  })

  it('keeps standing pins for a non-strike fill and reracks for a spare', () => {
    const firstNine = Array.from({ length: 9 }, () => [2, 3]).flat()
    expect(bowlingCard([...firstNine, 10, 7]).rack).toEqual({ fresh: false, standing: 3 })
    expect(bowlingCard([...firstNine, 10, 10]).rack).toEqual({ fresh: true, standing: 10 })
    expect(bowlingCard([...firstNine, 7, 3]).rack).toEqual({ fresh: true, standing: 10 })
    expect(bowlingCard([...firstNine, 10, 7, 3]).frames[9].marks).toEqual(['X', '7', '/'])
    expect(bowlingCard([...firstNine, 9, 0]).total).toBe(54)
    expect(bowlingCard([...firstNine, 9, 0]).complete).toBe(true)
    expect(() => addDelivery([...firstNine, 10, 7], 4)).toThrow(RangeError)
  })

  it('recaps each completed frame for three seconds and finishes after tenth-frame fill balls', async () => {
    const rolls = [0, 10, 6, 1, ...Array(7).fill(10), 10, 7, 3]
    let delivered = 0
    const world = createBowlingWorld(await loadRapier())
    const speak = vi.fn()
    vi.stubGlobal('window', { speechSynthesis: { speak, getVoices: () => [{ localService: true, lang: 'en-US' }] } })
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      readonly text: string
      constructor(text: string) { this.text = text }
    })
    try {
      const finish = vi.fn()
      const round = createRound('bowling', 14, { ...world, step: () => ({ pins: rolls[delivered++], gutter: false }) }, () => {}, finish)
      const recaps: number[] = []
      for (const [attempt] of rolls.entries()) {
        expect(round.launch({ turnId: 14, attempt, tMs: attempt, input: { sport: 'bowling', laneX: .22, headingRad: 0, power: .75 } })).toBe(true)
        round.advance(.025)
        const feedback = round.snapshot().feedback
        if (attempt === 1) expect(feedback?.title).toBe('Spare!')
        if (feedback?.completedFrame !== undefined) {
          recaps.push(feedback.completedFrame)
          expect(round.frameRecapElapsed()).toBe(0)
          expect(round.bowlingLane()).toBe(.22)
          for (let i = 0; i < 11; i++) round.advance(.25)
          expect(round.phase()).toBe('feedback')
          round.advance(.25)
        } else {
          expect(round.frameRecapElapsed()).toBeNull()
          for (let i = 0; i < 16 && round.phase() === 'feedback'; i++) round.advance(.075)
        }
        expect(round.frameRecapElapsed()).toBeNull()
      }
      expect(recaps).toEqual(Array.from({ length: 10 }, (_, i) => i + 1))
      expect(round.phase()).toBe('finished')
      expect(finish).toHaveBeenCalledExactlyOnceWith(bowlingCard(rolls).total, rolls)
      expect(speak).toHaveBeenCalledWith(expect.objectContaining({ text: 'Strike!' }))
      expect(speak).toHaveBeenCalledWith(expect.objectContaining({ text: 'Spare!' }))
    } finally {
      world.dispose()
      vi.unstubAllGlobals()
    }
  })

  it('shows the full scorecard in the recap and highlights the next frame', () => {
    const html = renderToStaticMarkup(createElement(ScoreOverlay, {
      sport: 'bowling',
      snapshot: { phase: 'feedback', attempt: 2, attempts: [7, 2], score: 9,
        feedback: { title: '2 pins', detail: '', celebration: false, completedFrame: 1 } },
    }))
    expect(html).toContain('class="ms-score-stack" data-frame-recap="true"')
    expect(html).toContain('Frame 1 complete')
    expect(html).toContain('Frame 2/10')
    expect(html).toContain('Score <b>9</b>')
    expect(html).toContain('Frame 1, 7 2, cumulative score 9')
    expect(html).toContain('data-current="true" aria-label="Frame 2, unplayed"')
    expect(html.match(/aria-label="Bowling frame scores"/g)).toHaveLength(1)
    expect(html.match(/<li /g)).toHaveLength(10)
  })

  it.each([
    { rolls: [10], mark: 'X', title: 'Strike!' },
    { rolls: [0, 10], mark: '/', title: 'Spare!' },
  ])('puts $title beside the frame score and $mark in the roll box', ({ rolls, mark, title }) => {
    const html = renderToStaticMarkup(createElement(ScoreOverlay, {
      sport: 'bowling',
      snapshot: { phase: 'feedback', attempt: rolls.length, attempts: rolls, score: 0,
        feedback: { title, detail: '', celebration: true, completedFrame: 1 } },
    }))
    expect(html).toContain(`class="ms-frame-callout">${title}`)
    expect(html).toContain(`data-mark="${mark}">${mark}`)
    expect(html).toContain('data-balls="3"')
    expect(html).toContain('Bonus pending')
  })

  it('tracks a ten-frame personal best independently from a three-frame score', () => {
    let data = '{"bowling:harper":85}'
    vi.stubGlobal('localStorage', { getItem: () => data, setItem: (_key: string, value: string) => { data = value } })
    try {
      expect(personalBest('Harper', 'bowling')).toBeNull()
      savePersonalBest('Harper', 'bowling', 67)
      expect(personalBest('Harper', 'bowling')).toBe(67)
      expect(JSON.parse(data)['bowling:harper']).toBe(85)
    } finally { vi.unstubAllGlobals() }
  })
})

describe('bowling collision world', () => {
  let rapier: Awaited<ReturnType<typeof loadRapier>>
  beforeAll(async () => { rapier = await loadRapier() })

  it('knocks down real pins and preserves the rest for a second delivery', () => {
    const world = createBowlingWorld(rapier)
    try {
      world.fire({ sport: 'bowling', laneX: 0.35, headingRad: -0.017, power: 0.7 })
      let result
      for (let i = 0; i < 250 && !result; i++) result = world.step()
      expect(result?.gutter).toBe(false)
      expect(result?.pins).toBeGreaterThan(0)
      expect(result?.pins).toBeLessThan(10)
      world.prepare(false)
      expect(world.pins.length).toBe(10 - result!.pins)
      expect(world.step()).toBeNull()
    } finally { world.dispose() }
  })

  it.each([-1, 1])('rolls through gutter %i to the end without pinfall', side => {
    const world = createBowlingWorld(rapier)
    try {
      world.fire({ sport: 'bowling', laneX: side * 0.47, headingRad: side * 0.115, power: 0.55 })
      let result
      for (let i = 0; i < 250 && !result; i++) result = world.step()
      expect(result).toEqual({ pins: 0, gutter: true })
      expect(world.ball.translation().x).toBeCloseTo(side * GUTTER_CENTER_X)
      expect(world.ball.translation().z).toBeLessThan(-11.5)
      world.prepare(false)
      expect(world.pins).toHaveLength(10)
    } finally { world.dispose() }
  })

  it.each([-1, 1])('hooks to side %i near the pins and resets for a straight shot', side => {
    const world = createBowlingWorld(rapier)
    try {
      const launch = { sport: 'bowling' as const, laneX: 0, headingRad: 0, power: .58, spin: side * .95 }
      const at = (z: number) => {
        for (let i = 0; i < 130 && world.ball.translation().z > z; i++) world.step()
        return world.ball.translation()
      }
      world.fire(launch)
      expect(at(-1.75).x).toBeCloseTo(0, 2)
      const nearRack = at(-7.9)
      expect(nearRack.x * side).toBeGreaterThan(.22)
      expect(Math.abs(nearRack.x - bowlingPathX(launch, BALL_START_Z - nearRack.z))).toBeLessThan(.08)
      world.prepare(true)
      world.fire({ ...launch, spin: 0 })
      expect(at(-7.9).x).toBeCloseTo(0, 2)
    } finally { world.dispose() }
  })
})

describe('archery flight', () => {
  it('scores center, ring boundaries, and misses', () => {
    expect(ringScore(0, TARGET.y)).toBe(10)
    expect(ringScore(TARGET.radius / 10, TARGET.y)).toBe(10)
    expect(ringScore(TARGET.radius / 10 + 0.001, TARGET.y)).toBe(9)
    expect(ringScore(TARGET.radius, TARGET.y)).toBe(1)
    expect(ringScore(TARGET.radius + 0.001, TARGET.y)).toBe(0)
  })

  it('uses power for speed and gravity drop, with the same preview and hit', () => {
    const aim = { x: 0, y: 0 }
    const slow = arrowFlight({ sport: 'archery', aim, power: 0.32 })
    const fast = arrowFlight({ sport: 'archery', aim, power: 0.70 })
    expect(slow.flightTime).toBeGreaterThan(fast.flightTime)
    expect(slow.hit.y).toBeLessThan(fast.hit.y)
    expect(fast.score).toBe(10)
    expect(fast.at(fast.flightTime)).toEqual(fast.hit)
  })
})

const players: Player[] = ['Harper', 'Jordan', 'Riley'].map((name, i) => ({
  name, id: String(i), avatar: 'mint', dominantHand: 'right',
}))

describe('championship reducer', () => {
  it.each([2, 3])('completes both events for %i players', count => {
    let match = newMatch('championship', players.slice(0, count), 101)
    expect(match.turns.map(({ sport }) => sport)).toEqual([
      ...Array(count).fill('bowling'), ...Array(count).fill('archery'),
    ])
    for (const [i, turn] of match.turns.entries()) {
      const score = { turnId: turn.id, sport: turn.sport, playerId: turn.player.id, score: i, attempts: [] }
      expect(matchReducer(match, { type: 'score', result: score })).toBe(match)
      match = matchReducer(match, { type: 'play', turnId: turn.id })!
      match = matchReducer(match, { type: 'score', result: score })!
      expect(matchReducer(match, { type: 'score', result: score })).toBe(match)
      match = matchReducer(match, { type: 'advance' })!
    }
    expect(match.phase).toBe('finished')
    expect(match.scores).toHaveLength(count * 2)
  })

  it('skips tied placement and awards shared final medals', () => {
    const scores: TurnScore[] = [
      ...[40, 40, 10].map((score, i) => ({ sport: 'bowling' as const, score, playerId: String(i), turnId: i, attempts: [] })),
      ...[26, 26, 10].map((score, i) => ({ sport: 'archery' as const, score, playerId: String(i), turnId: 3 + i, attempts: [] })),
    ]
    expect(standings(players, scores).map(({ rank, points }) => [rank, points])).toEqual([[1, 6], [1, 6], [3, 2]])
  })
})
