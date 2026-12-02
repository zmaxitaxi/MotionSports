export const BOWLING_FRAMES = 10

export type BowlingFrame = {
  rolls: number[]
  marks: string[]
  score: number | null
  complete: boolean
}

export type BowlingCard = {
  frames: BowlingFrame[]
  total: number
  complete: boolean
  rack: { fresh: boolean; standing: number } | null
}

function mark(pins: number): string {
  return pins === 10 ? 'X' : pins === 0 ? '–' : String(pins)
}

function readFrame(rolls: readonly number[], index: number, last: boolean): BowlingFrame {
  const [first, second, third] = rolls.slice(index, index + 3)
  if (first === undefined) return { rolls: [], marks: [], score: null, complete: false }
  if (!last && first === 10) {
    return { rolls: [first], marks: ['X'], score: third === undefined ? null : 10 + second + third, complete: true }
  }
  if (second === undefined) return { rolls: [first], marks: [mark(first)], score: null, complete: false }
  const spare = first < 10 && first + second === 10
  const marks = [mark(first), spare ? '/' : mark(second)]
  if (!last && spare) {
    return { rolls: [first, second], marks, score: third === undefined ? null : 10 + third, complete: true }
  }
  if (last && (first === 10 || spare)) {
    if (third === undefined) return { rolls: [first, second], marks, score: null, complete: false }
    marks.push(first === 10 && second < 10 && second + third === 10 ? '/' : mark(third))
    return { rolls: [first, second, third], marks, score: first + second + third, complete: true }
  }
  return { rolls: [first, second], marks, score: first + second, complete: true }
}

function nextRack(frame: BowlingFrame): NonNullable<BowlingCard['rack']> {
  const [first, second] = frame.rolls
  if (first === undefined || (first === 10 && (second === undefined || second === 10))) {
    return { fresh: true, standing: 10 }
  }
  if (second === undefined) return { fresh: false, standing: 10 - first }
  if (first + second === 10) return { fresh: true, standing: 10 }
  return { fresh: false, standing: 10 - second }
}

export function bowlingCard(rolls: readonly number[]): BowlingCard {
  const frames: BowlingFrame[] = []
  let index = 0
  for (let frame = 0; frame < BOWLING_FRAMES; frame++) {
    const current = readFrame(rolls, index, frame === BOWLING_FRAMES - 1)
    frames.push(current)
    index += current.rolls.length
  }
  const active = frames.find((frame) => !frame.complete)
  return {
    frames,
    total: frames.reduce((total, frame) => total + (frame.score ?? 0), 0),
    complete: active === undefined,
    rack: active ? nextRack(active) : null,
  }
}

export function addDelivery(rolls: readonly number[], pins: number): number[] {
  const { rack } = bowlingCard(rolls)
  if (!rack || !Number.isInteger(pins) || pins < 0 || pins > rack.standing) {
    throw new RangeError('Pinfall does not match the current bowling delivery')
  }
  return [...rolls, pins]
}
