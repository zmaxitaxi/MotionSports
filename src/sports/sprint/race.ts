// src/sports/sprint/race.ts
export type Side = 'left' | 'right';
export interface Stride { side: Side; tMs: number }

const FINISH_M = 100;
const DT = 1 / 60;            // one step = 1/60 second
const MAX_SPEED = 10.9;       // m/s
const CADENCE_GAIN = 2.65;    // speed = 2.65 * strides per second
const FIRST_CADENCE = 1.6;    // used after the very first stride
const ACCEL = 4.6;            // m/s^2
const DECEL = 5.4;            // m/s^2
const STALL_MS = 700;         // no stride for this long -> slow to a stop

interface Runner { distance: number; speed: number; finishTime: number | null }

export function createSprintRace() {
  let elapsed = 0; // seconds since Go
  let player: Runner = { distance: 0, speed: 0, finishTime: null };
  const rivalSpecs = [
    { target: 7.8, reaction: 0.18 },
    { target: 8.55, reaction: 0.28 },
  ];
  let rivals: Runner[] = rivalSpecs.map(() => ({ distance: 0, speed: 0, finishTime: null }));
  let lastStrideTMs: number | null = null;  // stride's own timestamp
  let lastStrideAt: number | null = null;   // race clock (ms) when it arrived
  let gaps: number[] = [];

  function acceptStride(stride: Stride) {
    if (player.finishTime !== null) return;
    if (lastStrideTMs !== null) {
        const gap = stride.tMs - lastStrideTMs;
        if (gap >= 120 && gap <= 650) {
            gaps.push(gap);
            if (gaps.length > 4) gaps.shift();
        } else {
            gaps = []; // new sequence, so cadence falls back to 1.6
        }
    }
    lastStrideTMs = stride.tMs;
    lastStrideAt = elapsed * 1000;
  }

  function cadence(): number {
    if (gaps.length === 0) return FIRST_CADENCE;
    const meanGapMs = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    return 1000 / meanGapMs;
  }

  function approach(speed: number, target: number): number {
    if (speed < target) return Math.min(target, speed + ACCEL * DT);
    return Math.max(target, speed - DECEL * DT);
  }

  function advance(r: Runner) {
    const prev = r.distance;
    r.distance += r.speed * DT;
    if (r.distance >= FINISH_M && r.finishTime === null) {
      const fraction = (FINISH_M - prev) / (r.distance - prev);
      r.finishTime = elapsed + fraction * DT; // exact crossing time
      r.distance = FINISH_M;
    }
  }

  function step() {
    if (player.finishTime === null) {
      const active = lastStrideAt !== null && elapsed * 1000 - lastStrideAt <= STALL_MS;
      const target = active ? Math.min(MAX_SPEED, CADENCE_GAIN * cadence()) : 0;
      player.speed = approach(player.speed, target);
      advance(player);
    }
    rivals.forEach((r, i) => {
      if (r.finishTime !== null) return;
      const spec = rivalSpecs[i];
      const target = elapsed >= spec.reaction ? spec.target : 0;
      r.speed = approach(r.speed, target);
      advance(r);
    });
    elapsed += DT;
  }

  function playerPlace(): number {
    const pf = player.finishTime;
    if (pf !== null) {
      // rank by finish time; within 0.01 s counts as a tie
      return 1 + rivals.filter(r => r.finishTime !== null && pf - r.finishTime > 0.01).length;
    }
    return 1 + rivals.filter(r => r.finishTime !== null || r.distance > player.distance).length;
  }

  function snapshot() {
    return {
      elapsed: player.finishTime ?? elapsed,
      player: { ...player },
      rivals: rivals.map(r => ({ ...r })),
      place: playerPlace(),
      finishTimes: [player, ...rivals].map(r => r.finishTime).filter((t): t is number => t !== null),
    };
  }

  function reset() {
    elapsed = 0;
    player = { distance: 0, speed: 0, finishTime: null };
    rivals = rivalSpecs.map(() => ({ distance: 0, speed: 0, finishTime: null }));
    lastStrideTMs = null; lastStrideAt = null; gaps = [];
  }

  return { acceptStride, step, snapshot, reset };
}