import './style.css';
import { createBoxingMatch, type BoxingAction, type Side } from '../match.ts';
import { drawRing } from '../BoxingScene.ts';
import { openCamera, type CameraSession } from '../camera.ts';
import { createBoxingSound } from './sound.ts';

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const canvas = find<HTMLCanvasElement>('canvas');
const video = find<HTMLVideoElement>('video');
const cameraButton = find<HTMLButtonElement>('#camera');
const cameraGuide = find('#camera-guide');
const keyboardMovement = find('#keyboard-movement');
const start = find<HTMLButtonElement>('#start');
const headline = find('#headline');
const description = find('#description');
const overlay = find('#overlay');
const status = find('#status');
const cue = find('#cue');
const player = find<HTMLMeterElement>('#player');
const rival = find<HTMLMeterElement>('#rival');
const clock = find('#clock');

let match = createBoxingMatch(1);
let mode: 'ready' | 'countdown' | 'playing' | 'finish' | 'result' = 'ready';
let finishStart = 0;
const fallDuration = 1500;
const floorHold = 550;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const sounds = createBoxingSound();
let countdown = 0;
let previous = performance.now();
let accumulator = 0;
let camera: CameraSession | null = null;
let request: AbortController | null = null;
const guardInputs = new Set<string>();
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
const heldMovement = new Set<string>();
let punchSide: Side = 'right';

function act(input: string) {
  if (mode !== 'playing') return;
  if (input === 'punch') {
    punchSide = punchSide === 'left' ? 'right' : 'left';
    match.acceptAction({ type: 'punch', side: punchSide, tMs: performance.now() });
  }
  if (input === 'left' || input === 'right') match.acceptAction({ type: 'dodge', side: input, tMs: performance.now() });
}

function disableCamera() {
  request?.abort();
  request = null;
  camera?.stop();
  camera = null;
  video.hidden = true;
  cameraGuide.hidden = true;
  keyboardMovement.hidden = false;
  heldMovement.clear();
  cameraButton.setAttribute('aria-pressed', 'false');
  cameraButton.textContent = 'Enable camera';
}

cameraButton.onclick = async () => {
  if (camera || request) {
    disableCamera();
    status.textContent = 'Keyboard and on-screen controls active.';
    return;
  }
  const pending = new AbortController();
  request = pending;
  cameraButton.textContent = 'Cancel camera';
  status.textContent = 'Loading camera tracking…';
  try {
    const session = await openCamera(video, pending.signal);
    if (pending.signal.aborted) {
      session.stop();
      return;
    }
    camera = session;
    video.hidden = false;
    cameraGuide.hidden = false;
    keyboardMovement.hidden = true;
    heldMovement.clear();
    cameraButton.setAttribute('aria-pressed', 'true');
    cameraButton.textContent = 'Disable camera';
  } catch (error) {
    if (pending.signal.aborted) return;
    disableCamera();
    status.textContent = error instanceof Error && error.name === 'NotAllowedError'
      ? 'Camera permission was denied. Keyboard and on-screen controls are available.'
      : 'Camera tracking could not start. Keyboard and on-screen controls are available.';
  } finally {
    if (request === pending) request = null;
  }
};

start.onclick = () => {
  sounds.unlock();
  match = createBoxingMatch(1);
  heldMovement.clear();
  camera?.reset();
  countdown = performance.now() + 3000;
  mode = 'countdown';
  start.hidden = true;
  headline.textContent = '3';
  description.textContent = 'Get ready';
  accumulator = 0;
};

const keys: Record<string, string> = { Space: 'punch', ArrowLeft: 'left', ArrowRight: 'right' };
window.addEventListener('keydown', event => {
  if (!camera && movementKeys.has(event.code) && !event.ctrlKey && !event.altKey && !event.metaKey) {
    heldMovement.add(event.code);
    if (mode === 'playing') event.preventDefault();
  }
  if (event.code.startsWith('Shift')) guardInputs.add(event.code);
  if (mode !== 'playing' || !keys[event.code] || (event.code === 'Space' && event.target instanceof HTMLButtonElement)) return;
  event.preventDefault();
  if (!event.repeat) act(keys[event.code]);
});
window.addEventListener('keyup', event => {
  guardInputs.delete(event.code);
  heldMovement.delete(event.code);
});
window.addEventListener('blur', () => {
  guardInputs.clear();
  heldMovement.clear();
});
window.addEventListener('pagehide', disableCamera);

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-action]')) {
  const input = button.dataset.action!;
  if (input !== 'guard') {
    button.onclick = () => act(input);
    continue;
  }
  button.onpointerdown = event => {
    button.setPointerCapture(event.pointerId);
    guardInputs.add('pointer');
  };
  button.onlostpointercapture = () => guardInputs.delete('pointer');
  button.onkeydown = event => {
    if (event.code === 'Space' || event.code === 'Enter') guardInputs.add('button');
  };
  button.onkeyup = () => guardInputs.delete('button');
  button.onblur = () => guardInputs.delete('button');
}

function animate(now: number) {
  const delta = Math.min(100, now - previous);
  previous = now;
  if (mode === 'countdown') {
    headline.textContent = String(Math.max(1, Math.ceil((countdown - now) / 1000)));
    if (now >= countdown) {
      mode = 'playing';
      overlay.hidden = true;
      canvas.focus();
      sounds.bell();
    }
  }
  const reading = camera?.sample(now);
  if (reading && status.textContent !== reading.message) status.textContent = reading.message;
  if (mode === 'playing') {
    let destination = reading?.position ?? null;
    if (!camera && heldMovement.size) {
      const x = Number(heldMovement.has('KeyD')) - Number(heldMovement.has('KeyA'));
      const z = Number(heldMovement.has('KeyS')) - Number(heldMovement.has('KeyW'));
      if (x || z) {
        const { playerPosition } = match.snapshot();
        destination = { x: playerPosition.x + x * 0.25, z: playerPosition.z + z * 0.25 };
      }
    }
    match.moveTo(destination);
    match.setGuard(guardInputs.size > 0 || Boolean(reading?.guard));
    const action: BoxingAction | null | undefined = reading?.action;
    if (action) match.acceptAction(action);
    accumulator += delta;
    while (accumulator >= 1000 / 60) {
      if (match.step()) sounds.punch();
      accumulator -= 1000 / 60;
    }
  }
  const state = match.snapshot();
  player.value = state.player;
  rival.value = state.rival;
  clock.textContent = String(Math.ceil(30 - state.elapsed));
  cue.hidden = mode !== 'playing' || (state.rivalPhase !== 'windup' && state.elapsed >= 0.65);
  cue.textContent = state.rivalPhase === 'windup' ? 'Incoming! Guard or dodge' : 'Go!';
  if (mode === 'playing' && state.result) {
    mode = 'finish';
    finishStart = now;
  }
  const decisive = state.result === 'win' || state.result === 'loss';
  const finishElapsed = now - finishStart;
  const finishProgress = decisive && (mode === 'finish' || mode === 'result')
    ? reducedMotion.matches ? 1 : Math.min(1, finishElapsed / fallDuration)
    : 0;
  if (mode === 'finish' && decisive) {
    cue.hidden = false;
    cue.textContent = !state.player || !state.rival ? 'Knockout!' : 'Round over';
  }
  const readyToShowResult = !decisive || finishElapsed >= (reducedMotion.matches ? 300 : fallDuration + floorHold);
  if (mode === 'finish' && state.result && readyToShowResult) {
    mode = 'result';
    headline.textContent = { win: 'You win!', loss: 'Rival wins', draw: 'Draw' }[state.result];
    description.textContent = `Health remaining · You ${state.player} · Rival ${state.rival}`;
    start.textContent = 'Play again';
    start.hidden = false;
    overlay.hidden = false;
    cue.hidden = true;
    start.focus();
  }
  drawRing(canvas, state, now, finishProgress);
  requestAnimationFrame(animate);
}
canvas.tabIndex = -1;
requestAnimationFrame(animate);
