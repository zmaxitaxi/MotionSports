import { BOWLING_STEP } from '../sports/bowling/physics'
import type { BowlingWorld } from '../sports/bowling/physics'
import { addDelivery, bowlingCard } from '../sports/bowling/scoring'
import { arrowFlight } from '../sports/archery/physics'
import type { Flight } from '../sports/archery/physics'
import type { AttemptResult, LaunchEvent, Sport } from '../motion/types'
import { playCue } from '../shared/audio'

type Phase = 'ready' | 'flight' | 'feedback' | 'finished'
export type Feedback = { title: string; detail: string; celebration: boolean }
export type RoundSnapshot = {
  phase: Phase
  attempt: number
  score: number
  attempts: number[]
  feedback: Feedback | null
}

export function createRound(
  sport: Sport,
  turnId: number,
  bowling: BowlingWorld | null,
  onChange: (state: RoundSnapshot) => void,
  onFinish: (score: number, attempts: number[]) => void,
) {
  if (sport === 'bowling' && !bowling) throw new Error('Bowling requires a physics world')
  let phase: Phase = 'ready'
  let attempts: number[] = []
  let flight: Flight | null = null
  const landed: Flight[] = []
  let flightElapsed = 0
  let physicsTime = 0
  let feedbackTime = 0
  let feedback: Feedback | null = null

  function snapshot(): RoundSnapshot {
    return {
      phase, attempt: attempts.length, attempts,
      score: sport === 'bowling' ? bowlingCard(attempts).total : attempts.reduce((sum, score) => sum + score, 0),
      feedback,
    }
  }

  function resolve(result: AttemptResult, gutter = false) {
    if (phase !== 'flight' || result.turnId !== turnId || result.attempt !== attempts.length) return
    if (result.sport === 'bowling') {
      const card = bowlingCard(attempts)
      const frame = card.frames.find(({ complete }) => !complete)
      const first = frame?.rolls[0]
      const isStrike = result.pins === 10
      const isSpare = !!frame && (frame.rolls.length === 1 && (first ?? 10) < 10 && first! + result.pins === 10
        || frame.rolls.length === 2 && first === 10 && frame.rolls[1] < 10 && frame.rolls[1] + result.pins === 10)
      attempts = addDelivery(attempts, result.pins)
      feedback = {
        title: isStrike ? 'Strike!' : isSpare ? 'Spare!' : gutter ? 'Gutter ball' : result.pins + (result.pins === 1 ? ' pin' : ' pins'),
        detail: isStrike ? 'All ten down' : isSpare ? 'Rack cleared' : '',
        celebration: isStrike || isSpare,
      }
    } else {
      if (flight) landed.push(flight)
      flight = null
      attempts = [...attempts, result.ringScore]
      feedback = {
        title: result.ringScore === 10 ? 'Bullseye!' : result.ringScore === 0 ? 'Miss' : result.ringScore + ' points',
        detail: result.ringScore === 10 ? 'Perfect shot' : '',
        celebration: result.ringScore === 10,
      }
    }
    if (feedback.celebration) playCue('win')
    else if (result.sport === 'archery' && result.ringScore > 0) playCue('hit')
    phase = 'feedback'
    feedbackTime = 0
    onChange(snapshot())
  }

  return {
    snapshot,
    phase: () => phase,
    attempt: () => attempts.length,
    bowling,
    landed,
    flight: () => flight ? { path: flight, elapsed: flightElapsed } : null,
    launch(event: LaunchEvent) {
      if (phase !== 'ready' || event.turnId !== turnId || event.attempt !== attempts.length || event.input.sport !== sport) return false
      phase = 'flight'
      feedback = null
      flightElapsed = 0
      physicsTime = 0
      if (event.input.sport === 'bowling') {
        bowling?.fire(event.input)
        playCue('roll')
      } else {
        flight = arrowFlight(event.input)
        playCue('arrow')
      }
      onChange(snapshot())
      return true
    },
    advance(dt: number) {
      const delta = Math.min(dt, 0.075)
      if (phase === 'flight') {
        if (bowling) {
          physicsTime = Math.min(0.095, physicsTime + delta)
          while (physicsTime >= BOWLING_STEP && phase === 'flight') {
            physicsTime -= BOWLING_STEP
            const result = bowling.step()
            if (result) resolve({ turnId, attempt: attempts.length, sport: 'bowling', pins: result.pins }, result.gutter)
          }
        } else if (flight) {
          flightElapsed += delta
          if (flightElapsed >= flight.flightTime) resolve({ turnId, attempt: attempts.length, sport: 'archery', ringScore: flight.score })
        }
      } else if (phase === 'feedback') {
        feedbackTime += delta
        if (feedbackTime < (feedback?.celebration ? 1.12 : 0.73)) return
        const card = bowling ? bowlingCard(attempts) : null
        if (card?.complete || (!bowling && attempts.length === 3)) {
          phase = 'finished'
          onFinish(snapshot().score, attempts)
        } else {
          if (card?.rack) bowling?.prepare(card.rack.fresh)
          phase = 'ready'
          feedback = null
          onChange(snapshot())
        }
      }
    },
  }
}

export type Round = ReturnType<typeof createRound>
