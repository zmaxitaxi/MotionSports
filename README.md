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

The MediaPipe model and WASM are served with the app. The browser processes camera frames locally and saves only completed personal records on the device. The approved plan in `PLAN.md` covers the sport rules, visual direction, release checks, and two-minute demo.

## Team workflow

- **Teammate 1** owns Sprint under `src/sports/sprint/` on `codex/sprint`.
- **Teammate 2** owns Boxing under `src/sports/boxing/` on `codex/boxing`.
- **Core integration** owns Bowling, Archery, the championship, the shared motion contract, and arcade routing. Both teammates can develop against `src/motion/types.ts` and the synthetic poses in `tests/`. Keep shared dependency and routing edits for the integration pass.
- Start from the latest `main`, keep each new sport playable in isolation, and attach a short keyboard or webcam playtest to its PR. Run the tests and build after updating from `main`.

```sh
git switch main
git pull --ff-only
git switch -c codex/sprint # Sprint teammate
# The other teammate uses git switch -c codex/boxing
```

## Sprint implementation plan

**Goal.** Run a 100 m race using small alternating arm movements while seated or standing. Show elapsed time, position, speed, and a device-local personal best. Two computer runners give the player a race from the first attempt.

| Workstream | Deliverable |
| --- | --- |
| Motion and tests | Build `src/sports/sprint/motion.ts`. Read timestamped shoulder-relative wrists from `MotionFrame` and use the player's calibrated swing range and speed. Emit a stride on a purposeful upward movement, require left/right alternation, and debounce each wrist. Clear the partial gesture on tracking loss and reset on handoff. Test with synthetic pose sequences at 15 and 20 Hz. |
| Race and scene | Build `src/sports/sprint/race.ts` and `SprintScene.tsx`. Integrate distance and speed at 60 Hz. Give the two rivals fixed pace curves, finish at 100 m, and compute actual placing from finish time. Reuse the avatar colors and console styling. Keep the race logic callable from tests without the canvas. |

Start with a stride signal `{ side: 'left' | 'right', tMs: number }`. Route alternating **A/D** key presses through the same signal, skipping OS key repeats. Require roughly 120–650 ms between alternating strides and enough movement to clear a fraction of the player's calibrated sweep range. Smooth cadence over the last few valid steps. Ease running speed toward cadence-based target speed and decay it when strides stop. Freeze a finished result so extra input cannot change the clock or rank.

Merge Sprint as an individual event first. The integration pass adds its arcade card, start and results screens, and a lowest-time record. Add it to the championship only after a complete race passes webcam and keyboard playtests and Bowling → Archery still completes through the podium.

Sprint is ready for review when a seated player can finish, same-side or jittery movements do not build cadence, a tracking interruption cannot create a stride, and the same synthetic race gives the same finish time and placement.

## Boxing implementation plan

**Goal.** Play a short arcade round against one computer-controlled athlete. A player's compact air gestures map to virtual punch, guard, and dodge actions. Players can stay seated or stand in place. Start with one round, health indicators, and a win, loss, or draw result.

| Component | Deliverable |
| --- | --- |
| Motion | Build `src/sports/boxing/motion.ts` against `MotionFrame` and `Calibration`. Detect a quick wrist movement out of a neutral guard as one virtual punch, two steady wrists near the shoulders as guard, and a brief shoulder tilt from neutral as a dodge. Scale travel and speed to the player. Require recovery between actions and clear partial gestures whenever tracking is lost. |
| Match | Build `src/sports/boxing/match.ts` with a fixed-step clock, a simple health model, and a computer opponent with visible windup and recovery. Resolve the player's guard and dodge in the simulation before scoring contact. Use a seeded opponent pattern for tests. |
| Scene | Build `BoxingScene.tsx` with a fixed ring camera and reuse the original avatars. Communicate windup, guard, and scoring through readable poses, color, and sound. Map Space to punch, Shift to guard, and arrows to dodge through the same action interface. |

Build the keyboard match first, then add webcam input. Keep Boxing behind its own standalone preview until both input modes pass. Test that held gestures cause one attack, tracking loss produces zero actions, guard and dodge affect scoring, and timeout produces a frozen result. The integration pass adds a selectable arcade card and results after the core championship is stable.
