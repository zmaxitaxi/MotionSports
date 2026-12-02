export const arcadeSports = {
  sprint: {
    name: 'Sprint', venue: 'Harbor Track', format: '200 m dash',
    description: 'The three starting lanes at Harbor Track, beside the waterfront grandstand',
    camera: 'Pump your left and right arms in turn. Keep an even rhythm.',
    framing: 'Keep both hands in view as you pump your arms.',
    keyboard: 'Alternate A and D to run. Keep an even rhythm through the finish.',
  },
  'table-tennis': {
    name: 'Table Tennis', venue: 'Cove Table Club', format: 'First to seven',
    description: 'A view from the near end of the blue table inside Cove Table Club',
    camera: 'Move your paddle hand as the ball reaches the ring.',
    framing: 'Keep your shoulders and paddle hand in view.',
    keyboard: 'Press Space as the ball reaches the ring.',
  },
} as const
export type PortedSport = keyof typeof arcadeSports
