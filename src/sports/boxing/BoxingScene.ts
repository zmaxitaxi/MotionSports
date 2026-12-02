import type { createBoxingMatch } from './match.ts';

type View = ReturnType<ReturnType<typeof createBoxingMatch>['snapshot']>;
type Point = [number, number];
const scenery = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function brushes(ctx: CanvasRenderingContext2D) {
  function line(points: Point[], color: string, width: number) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function polygon(points: Point[], color: string | CanvasGradient) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  function oval(x: number, y: number, rx: number, ry: number, color: string | CanvasGradient) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function round(x: number, y: number, w: number, h: number, r: number, color: string | CanvasGradient) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function shade(top: number, bottom: number, light: string, dark: string) {
    const fill = ctx.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, light);
    fill.addColorStop(1, dark);
    return fill;
  }
  return { line, polygon, oval, round, shade };
}

function drawArena(canvas: HTMLCanvasElement) {
  canvas.width = 1000;
  canvas.height = 520;
  const ctx = canvas.getContext('2d')!;
  const { line, polygon, oval, round, shade } = brushes(ctx);
  ctx.fillStyle = shade(0, 285, '#224769', '#589a9d');
  ctx.fillRect(0, 0, 1000, 520);
  for (const x of [104, 341, 659, 896]) {
    polygon([[x - 28, 18], [x + 28, 18], [x + 145, 258], [x - 145, 258]], '#d7fff916');
    round(x - 42, 12, 84, 14, 6, '#153550');
    for (let n = 0; n < 4; n++) round(x - 31 + n * 19, 17, 11, 4, 2, '#ecfff7');
  }
  const shirts = ['#4cbdae', '#ec7967', '#9aaeed', '#dfaa50', '#528ac0', '#b580a9'];
  const faces = ['#ffdaa8', '#c18261', '#a96952', '#efb388', '#dfaa7d'];
  for (let row = 0; row < 5; row++) {
    const y = 69 + row * 33;
    round(-8, y + 8, 1016, 28, 6, row % 2 ? '#244b63' : '#2b5c74');
    for (let i = 0; i < 44; i++) {
      const x = i * 24 + (row % 2) * 11 + (i * 17 % 7) - 15;
      const variation = i * 13 + row * 19;
      const head = y + variation % 6;
      round(x - 9, head + 4, 18, 17, 6, shirts[variation % shirts.length]);
      oval(x, head, 7.3, 8.1, faces[variation % faces.length]);
      oval(x, head - 4.6, 7.5, 4.5, variation % 4 ? '#493c45' : '#7a493c');
      if (row >= 2) for (const eye of [-1, 1]) oval(x + eye * 2.3, head + 0.7, 0.9, 1.15, '#27314a');
    }
    line([[0, y + 22], [1000, y + 22]], '#a5dbe349', 2);
  }
  round(421, 57, 158, 38, 8, '#153952');
  round(427, 62, 146, 28, 5, '#347789');
  ctx.font = '850 17px system-ui';
  ctx.fillStyle = '#e0fff7';
  ctx.textAlign = 'center';
  ctx.fillText('MOTION ARENA', 500, 82);

  polygon([[214, 219], [786, 219], [1000, 493], [0, 493]], shade(215, 493, '#bbdfd3', '#f5f1d3'));
  polygon([[0, 493], [1000, 493], [1000, 520], [0, 520]], shade(493, 520, '#4aabb1', '#235c76'));
  line([[0, 494], [1000, 494]], '#e4faf1', 4);
  line([[42, 468], [226, 233], [774, 233], [958, 468]], '#ffffff77', 3);
  polygon([[215, 219], [321, 219], [264, 282], [166, 282]], '#4292d250');
  polygon([[679, 219], [786, 219], [834, 282], [736, 282]], '#f4867355');
  oval(500, 368, 155, 63, '#759ba944');
  oval(500, 368, 141, 55, '#faffedb0');
  oval(500, 368, 130, 47, '#8dbec050');
  polygon([[500, 335], [551, 367], [500, 399], [449, 367]], '#396e8e86');
  polygon([[503, 342], [479, 368], [502, 368], [491, 389], [523, 359], [501, 359]], '#faffed');

  for (const [x, light, dark] of [[214, '#64c8f0', '#226797'], [786, '#ffae76', '#ab4d58']] as const) {
    round(x - 6, 131, 12, 95, 6, '#c8e0de');
    round(x - 12, 138, 24, 70, 8, shade(138, 208, light, dark));
    line([[x - 6, 146], [x - 6, 194]], '#ffffff6b', 2);
  }
  for (const [offset, color] of [[19, '#54b6c7'], [44, '#fff1d3'], [68, '#ed886c']] as const) {
    const rope: Point[] = [[3, 495 - offset], [214, 219 - offset], [500, 224 - offset], [786, 219 - offset], [997, 495 - offset]];
    line(rope, '#18455b79', 8);
    line(rope, color, 5);
  }
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const pulse = (age: number, peak: number, length: number) =>
  age <= peak ? clamp(age / peak) : clamp((length - age) / (length - peak));

function fighter(ctx: CanvasRenderingContext2D, state: View, y: number, size: number, player: boolean, now: number,
  finishProgress: number, fallDirection: number) {
  const { line, oval, round, shade, polygon } = brushes(ctx);
  const phase = player ? state.playerPhase : state.rivalPhase;
  const side = (player ? state.playerSide : state.rivalSide) === 'left' ? -1 : 1;
  const recoil = player ? state.playerRecoil : state.rivalRecoil;
  const stride = player ? state.playerStride : state.rivalStride;
  const loser = player ? state.result === 'loss' : state.result === 'win';
  const fall = loser ? clamp((finishProgress - 0.10) / 0.76) ** 2 : 0;
  const landing = loser && !reducedMotion.matches ? pulse(finishProgress - 0.86, 0.038, 0.14) : 0;
  const bounce = reducedMotion.matches || state.result ? 0 : Math.sin(now * 0.008 + (player ? 0 : 1.7)) * 2.6;
  const gait = reducedMotion.matches ? 0 : Math.sin(stride * 21) * 8;
  const guard = phase === 'guard' ? 1 : 0;
  const windup = phase === 'windup' ? clamp((state.rivalCycle - 57) / 26) : 0;
  const followThrough = finishProgress * 26;
  const jab = player && phase === 'punch' ? pulse(state.actionAge + followThrough, 7, 23)
    : !player && phase === 'recover' ? clamp(1 - (state.rivalCycle - 90 + followThrough) / 14) : 0;
  const dodge = phase === 'dodge' ? pulse(state.actionAge, 4, 15) : 0;
  const [light, mid, dark, trim] = player ? ['#70e6f4', '#237da9', '#164674', '#d4ffff'] : ['#ffba68', '#e16353', '#913e60', '#fff0c9'];
  const [skin, skinShadow] = player ? ['#c98460', '#8c4d48'] : ['#f0bd8b', '#b87765'];

  oval(8 + fallDirection * fall * size * 63, y + 3, size * (49 + fall * 39), size * 13, '#204d6550');
  ctx.translate(side * dodge * 40, y);
  ctx.scale(size, size);
  if (fall) {
    ctx.translate(fallDirection * fall * 15, -fall * 13 - landing * 6);
    ctx.rotate(fallDirection * fall * Math.PI * 0.51);
  }
  ctx.rotate(side * (dodge * 0.24 - jab * 0.09) + recoil * (player ? -0.09 : 0.13));
  for (const leg of [-1, 1]) {
    const lift = leg * gait;
    line([[leg * 19, -55], [leg * 23, -30 - lift / 2], [leg * 28, -11 - lift]], skinShadow, 18);
    round(leg * 27 - 16, -18 - lift, 32, 20, 8, shade(-20 - lift, 3 - lift, light, dark));
    round(leg * 27 - 17, -5 - lift, 34, 6, 3, '#eaf7ea');
  }
  ctx.translate(0, bounce + recoil * 6 + dodge * 8);
  round(-35, -86, 70, 41, 12, shade(-86, -45, mid, dark));
  line([[0, -65], [0, -45]], '#10254373', 3);
  round(-37, -90, 74, 11, 4, trim);
  round(-40, -139, 80, 54, 18, shade(-139, -85, light, mid));
  for (const edge of [-1, 1]) polygon([[edge * 30, -127], [edge * 22, -127], [edge * 16, -96], [edge * 23, -96]], '#ffffff4c');
  if (player) {
    polygon([[0, -129], [13, -114], [0, -99], [-13, -114]], dark);
    polygon([[0, -122], [7, -114], [0, -106], [-7, -114]], trim);
  }

  const head = -159 + recoil * 3;
  oval(0, head, 34, 35, shade(head - 35, head + 35, skin, skinShadow));
  oval(-32, head + 1, 6, 9, skin);
  oval(32, head + 1, 6, 9, skin);
  if (player) {
    oval(0, head - 7, 34, 29, shade(head - 34, head + 20, '#365e6d', '#102943'));
    for (const streak of [-13, 0, 13]) line([[streak - 8, head - 21], [streak + 4, head - 24]], '#578391', 2);
    round(-20, head + 11, 40, 6, 2, '#5dd9df');
  } else {
    round(-32, head - 36, 64, 29, 11, shade(head - 40, head - 8, '#684660', '#302a4a'));
    round(-34, head - 12, 68, 9, 3, '#f88862');
    for (const eye of [-1, 1]) {
      oval(eye * 12, head + 2, 5.1, recoil > 0.4 ? 1.5 : 6.3, '#fff7e6');
      oval(eye * 12, head + 2, 2.8, recoil > 0.4 ? 1 : 4.1, '#342741');
      line([[eye * 8, head - 5], [eye * 17, head - 8]], '#4d3548', 2.4);
    }
    line([[-6, head + 18], [0, head + 20], [6, head + 16]], '#774454', 2.8);
  }

  for (const hand of [-1, 1]) {
    const active = hand === side;
    const x = hand * (47 - 20 * guard + (active ? windup * 24 - jab * 22 : 0));
    const gloveY = -126 - guard * 26 - (active ? windup * 10 + jab * 31 : 0);
    line([[hand * 32, -123], [hand * 50, -102], [x, gloveY]], skinShadow, 20);
    line([[hand * 34, -123], [hand * 49, -105], [x, gloveY]], skin, 12);
    ctx.save();
    ctx.translate(x, gloveY);
    ctx.rotate(hand * (0.23 + (active ? windup * 0.35 - jab * 0.6 : 0)));
    round(-13, 9, 26, 15, 5, trim);
    oval(-hand * 14, 3, 9, 12, dark);
    oval(0, -4, 20 + (active ? jab * 5 : 0), 22, shade(-26, 19, light, dark));
    oval(-6, -14, 6, 3.5, '#ffffff69');
    if (active && windup > 0.62) {
      line([[16, -21], [21, -27]], '#fff1b0', 3);
      line([[23, -12], [30, -15]], '#fff1b0', 3);
    }
    ctx.restore();
  }
}

export function drawRing(canvas: HTMLCanvasElement, state: View, now: number, finishProgress: number) {
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.clientWidth || !canvas.clientHeight) return;
  const scale = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * scale);
  const h = Math.round(canvas.clientHeight * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  let scene = scenery.get(canvas);
  if (!scene) {
    scene = document.createElement('canvas');
    drawArena(scene);
    scenery.set(canvas, scene);
  }
  ctx.setTransform(w / 1000, 0, 0, h / 520, 0, 0);
  ctx.drawImage(scene, 0, 0);
  const { line } = brushes(ctx);
  const aspect = Math.min(1.4, (h / 520) / (w / 1000));
  for (const player of [false, true]) {
    const { x, z } = player ? state.playerPosition : state.rivalPosition;
    const screenX = 500 + x * (220 + z * 173);
    const y = 246 + z * 248;
    const size = 0.67 + z * 0.55;
    ctx.save();
    ctx.translate(screenX, 0);
    ctx.scale(aspect, 1);
    const fallDirection = Math.abs(x) > 0.25 ? -Math.sign(x) : player ? -1 : 1;
    fighter(ctx, state, y, size, player, now, finishProgress, fallDirection);
    ctx.restore();
    const recoil = player ? state.playerRecoil : state.rivalRecoil;
    if (recoil > 0 && !reducedMotion.matches && finishProgress < 0.25) {
      const impactY = y - size * 135;
      ctx.globalAlpha = recoil * (1 - finishProgress * 4);
      for (const [dx, dy] of [[-1, -0.5], [-0.6, -1], [0.7, -1], [1, -0.2], [0.8, 0.6]]) {
        line([[screenX + dx * 17, impactY + dy * 17], [screenX + dx * (48 - recoil * 14), impactY + dy * (48 - recoil * 14)]], '#fff5ba', 4);
      }
      ctx.globalAlpha = 1;
    }
  }
}
