import { ARROW_ORIGIN, TARGET } from '../sports/archery/physics'

export const metersPerYard = .9144
export const targetYards = Math.hypot(TARGET.x - ARROW_ORIGIN.x, TARGET.z - ARROW_ORIGIN.z) / metersPerYard
