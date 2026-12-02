export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const
export type Difficulty = typeof DIFFICULTIES[number]

export const opponents = {
  Easy:   { runnerPace: .78, reaction: 1.35, paddleSpeed: .70, shotSpeed: .85, placement: .67, pitchSeconds: 1.92, pitchVariation: .06, boxingCycle: 172, footwork: .64 },
  Medium: { runnerPace: 1, reaction: 1, paddleSpeed: 1, shotSpeed: 1, placement: 1, pitchSeconds: 1.55, pitchVariation: 0, boxingCycle: 132, footwork: .80 },
  Hard:   { runnerPace: 2.55, reaction: .83, paddleSpeed: 1.12, shotSpeed: 1.10, placement: 1.10, pitchSeconds: 1.34, pitchVariation: .15, boxingCycle: 108, footwork: .99 },
} satisfies Record<Difficulty, Record<string, number>>
