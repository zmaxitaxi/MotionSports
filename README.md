# Motion Sports

**Your body. Your controller.**

Motion Sports is a webcam-powered browser arcade. Bowling uses an underhand swing and a real pin collision simulation. Archery uses one wrist to aim and the other to draw and release. Two or three people can share a camera and compete across both events in the local championship.

The local teammate starter includes the console shell, shared motion contract, and tested sport rules. Bowling, Archery, and championship integration are in progress.

## Run locally

Use Node 24 LTS and desktop Chrome. From a clone of the project:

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

The MediaPipe model and WASM are served with the app. The browser processes camera frames locally and saves only completed personal records on the device. The [full build plan](./PLAN.md) covers the sport rules, visual direction, release checks, and two-minute demo.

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
