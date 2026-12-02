export type Vector = { x: number; z: number };
export type Swing = 'left' | 'right' | 'high';
type Fighter = {
  position: Vector;
  velocity: Vector;
  facing: number;
  fall: number;
  stagger: number;
  strike: Swing | null;
  age: number;
  guard: boolean;
};
export const radius = 5.5;
export const roundLength = 45;
export const stepTime = 1 / 60;
const reach = 2.30;
export const playerStrikeTick = 11;
export const rivalStrikeTick = 25;
export type DuelInput = { guard: boolean; swing?: Swing };
export type RoundResult = 'win' | 'loss' | 'draw';
export type DuelScore = { blue: number; red: number };
export const pointsToWin = 2;

export function scoreRound(score: DuelScore, result: RoundResult): DuelScore {
  if (score.blue >= pointsToWin || score.red >= pointsToWin) return score;
  return { blue: score.blue + Number(result === 'win'), red: score.red + Number(result === 'loss') };
}
const length = ({ x, z }: Vector) => Math.hypot(x, z);
const unit = (v: Vector): Vector => {
  const magnitude = length(v);
  return magnitude ? { x: v.x / magnitude, z: v.z / magnitude } : { x: 0, z: 0 };
};
const toward = (from: Vector, to: Vector) => unit({ x: to.x - from.x, z: to.z - from.z });
function fighter(z: number, facing: number): Fighter {
  return { position: { x: 0, z }, velocity: { x: 0, z: 0 }, facing, fall: 0, stagger: 0, strike: null, age: 0, guard: false };
}

export function createDuel() {
  const blue = fighter(1.06, Math.PI);
  const red = fighter(-1.06, 0);
  let time = 0;
  let botNext = 2.35;
  let botTurns = 0;
  let result: RoundResult | null = null;
  let impact: { kind: 'hit' | 'block'; position: Vector; time: number } | null = null;

  function advanceFighter(target: Fighter, direction: Vector, speed: number) {
    const drag = target.fall ? 0.985 : 0.85;
    target.position.x += (direction.x * speed + target.velocity.x) * stepTime;
    target.position.z += (direction.z * speed + target.velocity.z) * stepTime;
    target.velocity.x *= drag;
    target.velocity.z *= drag;
    if (target.fall || length(target.position) > radius) target.fall += stepTime;
    target.stagger = Math.max(0, target.stagger - stepTime);
  }

  function startSwing(target: Fighter, swing: Swing) {
    if (target.strike || target.stagger || target.fall) return;
    target.age = 0;
    target.strike = swing;
  }

  return {
    step(input: DuelInput) {
      if (result) {
        if (blue.fall > 0 && blue.fall < 1.3) advanceFighter(blue, { x: 0, z: 0 }, 0);
        if (red.fall > 0 && red.fall < 1.3) advanceFighter(red, { x: 0, z: 0 }, 0);
        return;
      }
      time += stepTime;
      const toRed = toward(blue.position, red.position);
      const distance = Math.hypot(blue.position.x - red.position.x, blue.position.z - red.position.z);
      const inReach = distance <= reach;

      blue.facing = Math.atan2(toRed.x, toRed.z);
      red.facing = blue.facing + Math.PI;
      if (!input.guard && input.swing) startSwing(blue, input.swing);
      if (time >= botNext && inReach) {
        startSwing(red, botTurns % 2 ? 'right' : 'left');
        botTurns++;
        botNext = time + 2.15;
      }
      blue.guard = input.guard && !blue.strike && !blue.stagger;
      red.guard = botTurns % 3 === 1 && !red.strike && !red.stagger
        && inReach && time >= botNext - 0.64 && time < botNext - 0.43;

      const hitBlue = red.strike !== null && red.age === rivalStrikeTick && inReach;
      const hitRed = blue.strike !== null && blue.age === playerStrikeTick && inReach;
      function contact(attacker: Fighter, target: Fighter, push: Vector) {
        const blocked = target.guard;
        impact = { kind: blocked ? 'block' : 'hit', position: {
          x: (attacker.position.x + target.position.x) / 2, z: (attacker.position.z + target.position.z) / 2,
        }, time };
        const moved = blocked ? attacker : target;
        const power = blocked ? -5.3 : attacker === blue ? 16.5 : 11.5;
        moved.velocity.x += push.x * power;
        moved.velocity.z += push.z * power;
        moved.stagger = blocked ? 0.30 : 0.41;
        moved.strike = null;
      }
      if (hitBlue) contact(red, blue, { x: -toRed.x, z: -toRed.z });
      if (hitRed) contact(blue, red, toRed);

      // Between exchanges, close the space created by knockback without accepting movement input.
      const approach = distance > reach ? Math.min(2.85, (distance - 2.16) / (2 * stepTime)) : 0;
      advanceFighter(blue, toRed, blue.stagger || blue.strike || blue.guard ? 0 : approach);
      advanceFighter(red, { x: -toRed.x, z: -toRed.z }, red.stagger || red.strike || red.guard ? 0 : approach);
      if (blue.strike && ++blue.age >= playerStrikeTick + 18) blue.strike = null;
      if (red.strike && ++red.age >= rivalStrikeTick + 23) red.strike = null;
      if (blue.fall || red.fall) result = blue.fall && red.fall ? 'draw' : blue.fall ? 'loss' : 'win';
      else if (time >= roundLength) result = 'draw';
    },
    view() {
      return { blue, red, time, result, impact };
    },
  };
}
export type DuelView = ReturnType<ReturnType<typeof createDuel>['view']>;
