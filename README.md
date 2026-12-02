# Motion Sports

**Your body. Your controller.**

Motion Sports is a webcam-powered browser arcade. Two or three people can share a camera and compete across Bowling and Archery in the local championship.

## Camera controls

- **Bowling.** Aim during the 10-second countdown before each roll. Match your hand to the outline and hold. Swing back until the backswing loads, then swing forward and up. The measured forward swing speed drives ball speed.
- **Archery.** Match your drawing wrist to the outline. Aim with one hand while pinching your thumb and index finger on the other hand and drawing back. When the grip locks, separate your thumb and index finger to shoot.
- **Camera view.** Choose Corner, Split screen, or Hide camera during a game. Visible previews draw the tracked body joints and the drawing hand when Archery recognizes it.

## Run locally

Use Node 24 LTS and desktop Chrome. From a checkout with the app source:

```sh
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). Use **Play with keyboard** to develop without a camera. Gameplay uses the arrow keys to aim and Space to charge and release. For webcam play, open the app on localhost or HTTPS and allow camera access.

```sh
npm test
npm run build
npm run preview
```

The MediaPipe models and WASM are served with the app. The browser processes camera frames locally and saves only completed personal records on the device. The full build plan covers the sport rules, visual direction, release checks, and two-minute demo. [Motion Sports plan](./PLAN.md)

## Team workflow

- **Teammate 1** owns [Sprint](./PLAN.md#sprint-teammate-plan) under `src/sports/sprint/` on `codex/sprint`.
- **Teammate 2** owns [Boxing](./PLAN.md#boxing-teammate-plan) under `src/sports/boxing/` on `codex/boxing`.
- **Core integration** owns Bowling, Archery, the championship, the shared motion contract, and arcade routing. Both teammates can develop against `src/motion/types.ts` and the synthetic poses in `tests/`. Keep shared dependency and routing edits for the integration pass.
- Start from the latest `main`, keep each new sport playable in isolation, and attach a short keyboard or webcam playtest to its PR. Run the tests and build after updating from `main`.

```sh
git switch main
git pull --ff-only
git switch -c codex/sprint # Sprint teammate
# The other teammate uses git switch -c codex/boxing
```
