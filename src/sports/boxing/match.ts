import { opponents, type Difficulty } from '../../core/shared/difficulty'
export type Side = 'left' | 'right';
export type BoxingAction = { type: 'punch' | 'dodge'; side: Side; tMs: number };
export type RingPosition = { x: number; z: number };
export const BOXING_ROUND_SECONDS = 30;
export const BOXING_STEP = 1 / 60;
type Result = 'win' | 'loss' | 'draw';
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function moveToward(position: RingPosition, target: RingPosition, speed: number) {
  const dx = target.x - position.x;
  const dz = target.z - position.z;
  const distance = Math.hypot(dx, dz);
  const step = Math.min(distance, speed * BOXING_STEP);
  if (distance > 0) {
    position.x += dx / distance * step;
    position.z += dz / distance * step;
  }
  return step;
}

export function createBoxingMatch(seed = 1, difficulty: Difficulty = 'Medium') {
  const opponent = opponents[difficulty];
  const cycleAt = (ticks: number) => Math.floor((ticks % opponent.boxingCycle) * 132 / opponent.boxingCycle);
  let random = seed >>> 0;
  let tick = 0;
  let player = 100;
  let rival = 100;
  let guard = false;
  let result: Result | null = null;
  let action: BoxingAction | null = null;
  let actionStart = 0;
  let interrupted = false;
  let lastTimestamp = -Infinity;
  let rivalSide: Side = 'left';
  let contact = false;
  let playerImpact = false;
  let lastPlayerImpact = -Infinity;
  let lastRivalImpact = -Infinity;
  let target: RingPosition | null = null;
  const playerPosition = { x: 0, z: 0.82 };
  const rivalPosition = { x: 0, z: 0.30 };
  let playerStride = 0;
  let rivalStride = 0;

  function playerPhase() {
    if (guard) return 'guard';
    if (!interrupted && action?.type === 'punch' && tick - actionStart < 27) return 'punch';
    if (!interrupted && action?.type === 'dodge' && tick - actionStart < 15) return 'dodge';
    return 'idle';
  }

  return {
    setGuard(value: boolean) {
      if (result) return;
      guard = value;
      if (guard) interrupted = true;
    },
    moveTo(position: RingPosition | null) {
      target = position && Number.isFinite(position.x) && Number.isFinite(position.z)
        ? { x: clamp(position.x, -1, 1), z: clamp(position.z, 0.35, 0.94) }
        : null;
    },
    acceptAction(next: BoxingAction) {
      const lock = action?.type === 'punch' ? 27 : 23;
      if (result || guard || !Number.isFinite(next.tMs) || next.tMs <= lastTimestamp || (action && tick - actionStart < lock)) return;
      action = next;
      actionStart = tick;
      interrupted = false;
      lastTimestamp = next.tMs;
    },
    step() {
      if (result) return;
      const phase = playerPhase();
      tick++;
      const cycle = cycleAt(tick);
      if (cycle >= 57 && cycleAt(tick - 1) < 57) {
        random = (Math.imul(1664525, random) + 1013904223) >>> 0;
        rivalSide = random >>> 31 ? 'right' : 'left';
      }
      if (target) {
        playerStride += moveToward(playerPosition, { ...target, z: Math.max(target.z, rivalPosition.z + 0.2) }, 1.6);
      }
      if (cycle < 57 || cycle >= 105) {
        const rivalTarget = {
          x: clamp(playerPosition.x + Math.sin(tick / 38) * 0.35, -1, 1),
          z: Math.max(0.08, playerPosition.z - 0.45 + Math.sin(tick / 59) * 0.10),
        };
        rivalStride += moveToward(rivalPosition, rivalTarget, opponent.footwork);
      }
      // Fighters face across the ring, so a strike must overlap the opponent's lane and reach in depth.
      const aligned = Math.abs(playerPosition.x - rivalPosition.x) <= 0.40;
      const inReach = aligned && Math.abs(playerPosition.z - rivalPosition.z) <= 0.60;
      contact = cycle >= 90 && cycleAt(tick - 1) < 90 && inReach && phase !== 'dodge';
      const playerContact = phase === 'punch' && tick - actionStart === 7;
      playerImpact = Boolean(playerContact && inReach);
      if (playerImpact) {
        rival = Math.max(0, rival - 11);
        lastPlayerImpact = tick;
      }
      if (contact) {
        player = Math.max(0, player - (phase === 'guard' ? 4 : 14));
        lastRivalImpact = tick;
      }
      if (!player || !rival || tick === BOXING_ROUND_SECONDS / BOXING_STEP) {
        result = player === rival ? 'draw' : player > rival ? 'win' : 'loss';
      }
      return playerImpact || contact;
    },
    snapshot() {
      const cycle = cycleAt(tick);
      // The avatar rigs face +z before applying these rotations.
      const rivalYaw = Math.atan2(playerPosition.x - rivalPosition.x, playerPosition.z - rivalPosition.z);
      return {
        elapsed: tick * BOXING_STEP, player, rival, result, playerPhase: playerPhase(),
        playerSide: action?.side ?? 'left', rivalSide,
        rivalPhase: cycle >= 90 ? 'recover' : cycle >= 57 ? 'windup' : 'idle',
        contact, playerImpact,
        playerPosition: { ...playerPosition }, rivalPosition: { ...rivalPosition },
        playerYaw: rivalYaw + Math.PI, rivalYaw,
        playerStride, rivalStride,
        actionAge: tick - actionStart,
        rivalCycle: cycle,
        playerRecoil: Math.max(0, 1 - (tick - lastRivalImpact) / 13),
        rivalRecoil: Math.max(0, 1 - (tick - lastPlayerImpact) / 13),
      };
    },
  };
}

export type BoxingSnapshot = ReturnType<ReturnType<typeof createBoxingMatch>['snapshot']>;
