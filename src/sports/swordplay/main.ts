import '../../core/visuals/console.css';
import './style.css';
import { cameraMessage, connectCamera } from '../../core/motion/camera.ts';
import { createGripTracker, type GripTracker } from '../../core/motion/hand.ts';
import { createDuel, pointsToWin, rivalStrikeTick, roundLength, scoreRound, stepTime, type DuelInput, type DuelScore, type Swing } from './duel.ts';
import { createSwordMotion } from './motion.ts';
import { createScene } from './scene.ts';

const node = <T extends HTMLElement>(id: string) => document.querySelector<T>(id)!;
const canvas = node<HTMLCanvasElement>('canvas');
const cameraButtons = [node<HTMLButtonElement>('#camera'), node<HTMLButtonElement>('#setup-camera')];
const start = node<HTMLButtonElement>('#start');
const guard = node<HTMLButtonElement>('#guard');
const attack = node<HTMLButtonElement>('#swing');
const overlay = node('#overlay');
const headline = node('#headline');
const summary = node('#summary');
const timer = node('#timer');
const round = node('#round');
const meters = { blue: node('#blue-score'), red: node('#red-score') };
const cue = node('#cue');
const status = node('#status');
const guide = node('#camera-guide');
const preview = node<HTMLVideoElement>('#preview');

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let scene: ReturnType<typeof createScene> | undefined;
try {
  scene = createScene(canvas);
} catch {
  headline.textContent = '3D graphics unavailable';
  summary.textContent = 'Open this game in a browser with WebGL enabled.';
  for (const button of [start, guard, attack, ...cameraButtons]) button.disabled = true;
}
const motion = createSwordMotion();
let duel = createDuel();
let score: DuelScore = { blue: 0, red: 0 };
let phase: 'ready' | 'countdown' | 'play' | 'fall' | 'result' = 'ready';
let phaseUntil = 0;
let previous = performance.now();
let accumulator = 0;
let cameraRequest: AbortController | null = null;
let lastTracking = -Infinity;
let cameraInput: DuelInput | null = null;
let queued: Swing | undefined;
let nextSwing: Swing = 'left';
const keys = new Set<string>();
const buttons = new Set(['ShiftLeft', 'ShiftRight', 'Space']);

function showScore() {
  for (const side of ['blue', 'red'] as const) {
    meters[side].setAttribute('aria-label', `${side === 'blue' ? 'You' : 'Rival'}, ${score[side]} round wins`);
    meters[side].querySelectorAll('i').forEach((point, index) => point.classList.toggle('earned', index < score[side]));
  }
}

function swing() {
  if (phase !== 'play') return;
  queued = nextSwing;
  nextSwing = nextSwing === 'left' ? 'right' : 'left';
}

window.addEventListener('keydown', event => {
  if (phase !== 'play' || !buttons.has(event.code) || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
  event.preventDefault();
  keys.add(event.code);
  if (event.code === 'Space' && !event.repeat) swing();
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
attack.onclick = swing;
guard.onpointerdown = event => {
  guard.setPointerCapture(event.pointerId);
  keys.add('PointerGuard');
};
guard.onlostpointercapture = () => keys.delete('PointerGuard');
guard.onkeydown = event => {
  if (event.code === 'Space' || event.code === 'Enter') keys.add('ButtonGuard');
};
guard.onkeyup = () => keys.delete('ButtonGuard');
guard.onblur = () => keys.delete('ButtonGuard');

function showCameraState(label: string, active = false) {
  for (const button of cameraButtons) {
    button.textContent = label;
    button.setAttribute('aria-pressed', String(active));
  }
}

function stopCamera(message = '') {
  cameraRequest?.abort();
  cameraRequest = null;
  cameraInput = null;
  lastTracking = -Infinity;
  preview.srcObject = null;
  preview.hidden = guide.hidden = true;
  showCameraState('Enable camera');
  status.textContent = message;
  motion.reset();
}
window.addEventListener('pagehide', () => stopCamera());
async function toggleCamera() {
  if (cameraRequest) {
    stopCamera();
    return;
  }
  const request = new AbortController();
  cameraRequest = request;
  showCameraState('Cancel camera');
  status.textContent = 'Loading camera tracking…';
  try {
    let hands: GripTracker | undefined;
    let handTrackingFailed = false;
    let nextHand: 'left' | 'right' = 'right';
    const palmSeen = { left: 0, right: 0 };
    const palmTime = { left: -Infinity, right: -Infinity };
    request.signal.addEventListener('abort', () => hands?.close(), { once: true });
    const connection = await connectCamera(request.signal, frame => {
      const { sample } = frame;
      const reading = motion.update(sample);
      if (hands) {
        const otherHand = nextHand === 'left' ? 'right' : 'left';
        const hand = (sample.joints[`${nextHand}Wrist`]?.confidence ?? 0) >= 0.6 ? nextHand : otherHand;
        try {
          const palm = hands.sample(preview, frame, hand);
          if (palm) {
            palmSeen[hand] = palm.palmUp ? (sample.tMs - palmTime[hand] < 260 ? palmSeen[hand] + 1 : 1) : 0;
            palmTime[hand] = sample.tMs;
            nextHand = hand === 'left' ? 'right' : 'left';
          }
        } catch {
          hands.close();
          hands = undefined;
          handTrackingFailed = true;
        }
      }
      const palmUp = !handTrackingFailed && (['left', 'right'] as const)
        .some(hand => palmSeen[hand] >= 2 && sample.tMs - palmTime[hand] < 240);
      const message = palmUp || reading.input.guard ? 'Blocking'
        : handTrackingFailed ? 'Palm tracking unavailable. Hold both fists side by side to block.'
        : !reading.ready ? 'Keep both shoulders and wrists visible.' : 'Arm tracking ready.';
      if (status.textContent !== message) status.textContent = message;
      lastTracking = sample.tMs;
      cameraInput = { guard: reading.input.guard || palmUp };
      if (phase === 'play' && reading.input.swing && !palmUp) queued = reading.input.swing;
    }, error => stopCamera(cameraMessage(error)));
    if (request.signal.aborted) return;
    preview.srcObject = connection.video.srcObject;
    preview.hidden = guide.hidden = false;
    showCameraState('Disable camera', true);
    void createGripTracker().then(tracker => {
      if (request.signal.aborted) tracker.close();
      else hands = tracker;
    }).catch(() => { handTrackingFailed = true; });
  } catch (error) {
    if (!request.signal.aborted) stopCamera(cameraMessage(error));
  }
}
for (const button of cameraButtons) button.onclick = toggleCamera;

start.onclick = () => {
  if (score.blue >= pointsToWin || score.red >= pointsToWin) score = { blue: 0, red: 0 };
  showScore();
  round.textContent = `Round ${score.blue + score.red + 1}`;
  duel = createDuel();
  motion.reset();
  keys.clear();
  queued = undefined;
  cameraInput = null;
  phase = 'countdown';
  phaseUntil = performance.now() + 3000;
  headline.textContent = '3';
  summary.textContent = 'Get ready';
  start.hidden = true;
  accumulator = 0;
};

function animate(now: number) {
  const delta = Math.min(.1, (now - previous) / 1000);
  previous = now;
  if (phase === 'countdown') {
    const remaining = phaseUntil - now;
    headline.textContent = String(Math.max(1, Math.ceil(remaining / 1000)));
    if (remaining <= 0) {
      overlay.hidden = true;
      phase = 'play';
      canvas.focus({ preventScroll: true });
    }
  }

  const activeInput = now - lastTracking < 200 ? cameraInput : null;
  if (phase === 'play' || phase === 'fall') {
    accumulator += delta;
    while (accumulator >= stepTime) {
      const pressed = (...options: string[]) => options.some(key => keys.has(key));
      duel.step({
        guard: pressed('ShiftLeft', 'ShiftRight', 'PointerGuard', 'ButtonGuard') || Boolean(activeInput?.guard),
        swing: queued,
      });
      queued = undefined;
      accumulator -= stepTime;
    }
  }

  const state = duel.view();
  timer.textContent = String(Math.max(0, Math.ceil(roundLength - state.time)));
  const windup = state.red.strike && state.red.age <= rivalStrikeTick;
  const impact = state.impact && state.time - state.impact.time < .44;
  cue.hidden = phase !== 'play' || !(state.time < .6 || windup || impact || state.red.guard);
  cue.textContent = state.time < .6 ? 'Go!' : impact ? state.impact!.kind === 'block' ? 'Blocked!' : 'Clean hit!'
    : windup ? 'Incoming swing' : 'Rival blocking';
  if (phase === 'play' && state.result) {
    phase = 'fall';
    phaseUntil = now + (state.blue.fall || state.red.fall ? reduced.matches ? 750 : 1300 : 0);
  }
  if (phase === 'fall') {
    cue.hidden = false;
    cue.textContent = state.blue.fall || state.red.fall ? 'Knockout!' : 'Time!';
  }
  if (phase === 'fall' && now >= phaseUntil && state.result) {
    phase = 'result';
    cue.hidden = true;
    score = scoreRound(score, state.result);
    showScore();
    const matchOver = score.blue >= pointsToWin || score.red >= pointsToWin;
    headline.textContent = matchOver ? (score.blue >= pointsToWin ? 'You win the match!' : 'Rival wins the match')
      : { win: 'You win the round!', loss: 'Rival wins the round', draw: 'Round drawn' }[state.result];
    summary.textContent = state.result === 'draw' ? 'No point awarded. Replay this round.'
      : `You ${score.blue} · Rival ${score.red}`;
    start.textContent = matchOver ? 'Play again' : state.result === 'draw' ? 'Replay round' : 'Next round';
    start.hidden = overlay.hidden = false;
    start.focus({ preventScroll: true });
  }
  scene?.render(state, now / 1000);
  requestAnimationFrame(animate);
}
if (scene) requestAnimationFrame(animate);
