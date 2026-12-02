# Motion Sports — Webcam-Powered Sports Console

**Your body. Your controller.**

## Console experience

Launch with **Bowling, Archery, and a local championship for two or three players**. The differentiator is a championship where each player calibrates to their own comfortable movement, then uses distinct physical gestures to control a bowling ball and a bow. Judges should feel the connection between their movement and the result before hearing how the tracking works.

- **First play.** Enter a name, pick one of three original avatars and a dominant hand, enable the camera, and complete a short calibration. The arcade opens with Bowling, Archery, and Championship. Aim for a first playable attempt within **15–30 seconds**, excluding the initial model download. Preselect a name and avatar to speed up the demo.
- **Play and replay.** Solo camera play opens directly in the venue. Bowling gives you five seconds to aim. Once the hand ring is visible, a steady hold unlocks the sporting gesture. Championship adds player handoffs, a short animated tutorial, event standings, and an animated medal podium. Results offer **Play Again** or **Rematch** with the same roster.
- **Art and sound.** Give Bowling a coastal arcade alley and Archery a bright outdoor range. Use one original low-poly avatar rig with three colorways for profile selection, tutorials, and podium celebrations. Build both scenes from procedural geometry. Follow the ball or arrow in flight and hold on impact. Keep the view stable in reduced-motion mode. Give pin collisions, arrow impacts, strikes, and bullseyes distinctive sounds and effects.
- **Controls and accessibility.** Keep the lane and target clear, with the score, power, and tracking status at the edges. Include a small mirrored webcam preview, visible focus, mute, and reduced-motion support. Offer keyboard play from setup and recovery. Arrow keys aim, and holding and releasing Space charges and launches through the same game logic as the webcam.
- **Gameplay layouts.** Default to a 3D playfield with a small corner preview. Offer **Split screen** for equal space between the game and mirrored webcam, side by side on desktop and stacked on narrow screens. Offer **Hide camera** for a full 3D view. The round and calibration continue when the layout changes. Calibration uses a larger video view with a joint overlay to help players find their framing.

## Architecture, stack, and calibration

### Technology choices

| Area | Decision |
| --- | --- |
| App and graphics | Keep **React 19, TypeScript, Vite, Three.js, and React Three Fiber 9**. Use one canvas and a DOM HUD. Plain Three.js is viable, but R3F lets the scene and the React setup, handoff, and results screens share one app with less lifecycle code. [React Three Fiber setup](https://r3f.docs.pmnd.rs/getting-started/introduction) |
| Vision | Use **MediaPipe Pose Landmarker Lite** for one player at a time. Track shoulders, elbows, wrists, and optional hips. Use **MediaPipe Gesture Recognizer** in a crop around Archery’s drawing hand to measure finger joints for pinch release. [Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web), [Gesture Recognizer](https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer?tab=Web) |
| Physics | Use **Rapier 3D** with primitive colliders for Bowling and an analytic projectile for Archery. Pin-to-pin collisions justify a solver. Arrow flight needs one trajectory and one target-plane intersection. [Rapier JavaScript setup](https://rapier.rs/docs/user_guides/templates/getting_started_js/) |
| State and presentation | Use a React reducer for screens, the roster, turns, and results. Keep motion and transforms in refs. Plain CSS covers the game UI, Web Audio covers cues, and LocalStorage holds completed device-local records. Zustand and Tailwind add setup for a small surface. |
| Delivery | Build a static Vercel deployment. Serve the pinned model and the WASM files matching the locked MediaPipe package with the app. Prepare the same build on `localhost` for the venue. Camera frames and inference stay in browser memory. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite), [Camera permissions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) |

### Module boundaries and TypeScript contract

The camera adapter produces timestamped samples. The motion engine calibrates, filters, and normalizes them. Sport recognizers produce a continuous preview plus a one-shot launch. Each simulation owns its rules and physics, and emits a scored outcome. Rendering reads simulation state. The championship reducer advances turns from completed results.

```text
src/core/app/         Bowling and Archery setup, HUD, and results
src/core/motion/      Bowling and Archery vision, calibration, filtering, and inputs
src/core/sports/      Bowling and Archery game rules and physics
src/sports/           Sports Plaza games and standalone teammate modules
src/core/championship/ Roster, turns, placements, medals
src/core/shared/      Keyboard input, audio, and records
public/vision/        Pinned model and matching WASM
tests/core/           Bowling, Archery, and championship tests
```

```ts
type Side = 'left' | 'right'
type Joint = `${Side}${'Shoulder' | 'Elbow' | 'Wrist' | 'Index' | 'Pinky' | 'Hip'}`
type Vec2 = { x: number; y: number }
type Point = { position: Vec2; confidence: number; depth?: number }
type Joints<T> = Partial<Record<Joint, T>>

type PoseSample = { tMs: number; joints: Joints<Point> }
type Calibration = {
  dominantHand: Side
  shoulderWidth: number
  torsoLean?: number
  aimNeutral: Vec2
  drawRange: readonly [ready: number, comfortable: number]
  swing: { readyX: number; readyY: number; range: number; referenceSpeed: number }
}
type MotionFrame = {
  tMs: number
  tracking: 'acquiring' | 'ready' | 'lost'
  joints: Joints<Point & { velocity: Vec2; depthSpeed?: number }>
  rescaling?: true
  wristOccluded?: true
  torsoTilt?: number
}
type Launch =
  | { sport: 'bowling'; laneX: number; headingRad: number; power: number; spin?: number }
  | { sport: 'archery'; aim: Vec2; power: number }

type Attempt = { turnId: number; attempt: number }
type LaunchEvent = Attempt & { tMs: number; input: Launch }
type SportInput = { preview: Launch | null; fire: LaunchEvent | null }
type AttemptResult = Attempt & (
  | { sport: 'bowling'; pins: number }
  | { sport: 'archery'; ringScore: number }
)
```

Consume each launch and result once for its active turn and attempt. Use the same contract for live camera input, keyboard control, and synthetic tests.

### Personalized motion and recovery

1. **Measure the player.** Frame both shoulders and wrists, seated or standing. Hold a single comfortable neutral pose for about half a second. Estimate usable draw and swing ranges from shoulder width and forearm reach. Carry the player’s dominant hand and neutral aim into both sports.
2. **Normalize and smooth.** Aspect-correct coordinates, mirror once, center frames on the shoulders, and scale by shoulder width. Use hips when available to compensate for torso lean. Smooth with a 60 ms time constant and estimate wrist velocities and depth change from sample timestamps.
3. **Gate uncertain input.** Use a 0.6 confidence floor for the required body joints and tell the player to move back when shoulders or wrists leave view. A pose older than 220 ms cannot launch. Require about 250 ms of valid tracking to reacquire and automatically adjust to a sustained change in camera distance. Preserve the turn and let a committed launch finish. Draw body joints on the visible camera preview throughout play.
4. **Run the loops independently.** Request video only on a click, with ideal 640×480 at 30 fps and audio disabled. Process new pose frames up to about 20 Hz. In Archery, sample fingers around the drawing wrist after setup. Keep rendering on its own loop with no per-landmark React updates. Clear gesture state on pause, handoff, or input switch. Stop camera tracks when the player leaves the session or switches to keyboard. [MediaPipe web inference](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web)

## Sports and championship

### Bowling

- **Aim and outline.** Give the player five seconds to move the throwing hand left or right and aim each delivery. When the aim locks, show a generous ring centered on the calibrated hand position. Hold anywhere in the ring for about a third of a second. Each ball gets a new aim period.
- **Swing.** Use the held wrist pose as the starting point. Require a deliberate backswing confirmed over several samples, then detect a forward or upward follow-through from the deepest part of the swing. Carry a committed backswing through brief wrist occlusion when the elbow and shoulders remain visible. Release requires clear wrist tracking. Measure forward wrist speed over consecutive samples and show it through the result.
- **Physics.** Step a lane, ball, and ten dynamic pins at 60 Hz. Use a sphere for the ball, simple upright pin colliders, and continuous collision detection on the ball. Resolve gutters before the rack. Count tipped or displaced pins when motion settles, with a four-second cap. Keep standing pins for the next delivery. Generate impact audio from collisions and celebrate actual strikes and spares. [Rapier rigid bodies](https://rapier.rs/docs/user_guides/javascript/rigid_bodies/)
- **Hook control.** A lateral wrist snap during the forward release sets signed spin. The ball travels straight off the hand and curves toward the selected side as it approaches the rack. Show the curved aim guide and the amount of hook. Keyboard players can set the hook with **A** or **D**.
- **Scoring.** Play ten frames. The first nine end on a strike or after two deliveries. The tenth includes fill balls for a strike or spare. Show the running total and pending bonuses. End each completed frame with a front-facing view of the bowler and the running score. Reduced motion uses a direct cut. Twelve strikes score **300**. [USBC scoring rules](https://bowl.com/keeping-score)

### Archery

- **Aim and draw.** Match the dominant wrist to the outline. Keep the non-dominant wrist on the target while pinching your thumb and index finger on the drawing hand. Draw back and aim steadily for about one tenth of a second above half of the calibrated draw. Show the draw strength, sight, and grip status.
- **Release.** Track 21 hand landmarks around the drawing wrist. After a lock, separating the thumb and index finger across two samples fires with the aim and power from just before release. Other fingers can stay curled. A recognized fist-to-open release also works. When finger tracking cannot lock, a deliberate downward wrist follow-through can release the shot. Reset grip evidence after every launch and on tracking loss. [MediaPipe Gesture Recognizer](https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer?tab=Web)
- **Flight and score.** Use draw power for forward speed, aim for lateral and vertical velocity, and constant gravity. Calculate the reticle and target-plane impact from the same trajectory. Score ten concentric rings from 10 to 1, with 0 for a miss. Give each player three arrows and celebrate bullseyes. Add wind after the base sight and controls are proven.

### Championship

Play **Bowling → Archery**. Each player finishes their event before passing the camera, which keeps handoffs and recalibration short. Set up each player on their first turn and reuse their calibration for the second event after a quick framing check.

Award **3, 2, and 1 point** for event placement. Ties share the same placement and points, with the next rank skipped. Rank the final podium by total points and share medals on a tie. Show raw event scores beside points so players can see how the standings were decided. Save each completed personal best under the player’s name on that device. Use the same sport rules in standalone and championship play.

## Build schedule, parallel work, and demo

Bowling, Archery, personalized camera controls, and the two-event championship form the launch target. The core integrator builds these and reviews changes to app routing, shared interfaces, and dependencies. The visual workstream owns the arcade art, avatars, and venue decoration. The two teammates develop Sprint and Boxing in parallel.

| Owner | Branch | Owned implementation |
| --- | --- | --- |
| Core integration | `codex/core-games` | Shared motion, Bowling, Archery, championship, routing, and final integration |
| Teammate 1 | `codex/sprint` | Sprint input, race simulation, and scene under `src/sports/sprint/` |
| Teammate 2 | `codex/boxing` | Boxing input, opponent simulation, and scene under `src/sports/boxing/` |

Once the scaffold is available on `main`, each teammate branches or creates a worktree from that commit. Develop with the shared TypeScript contracts and synthetic poses, then exercise real webcam input in a standalone preview. Keep each sport's development entry and styles in its own directory. Bring each tested sport into arcade routing in a small integration PR, then smoke-test Bowling → Archery → podium. [Git worktrees](https://git-scm.com/docs/git-worktree)

| Elapsed | Checkpoint |
| --- | --- |
| **0:00–0:20** | Scaffold, lock dependencies, stage model files, establish types, and check Vercel access. |
| **0:20–0:55** | Get a real camera sample through calibration and make a live swing launch a virtual ball. Test ten swings and a tracking interruption. |
| **0:55–1:45** | Complete Bowling collisions, rack resets, ten-frame scoring, sound, and keyboard play. Verify a known strike and spare early with fixed launch inputs. |
| **1:45–2:30** | Complete Archery’s two-hand aim and draw, release fallback, three-shot round, impact reticle, scoring, and keyboard play. |
| **2:30–3:15** | Integrate profiles, both sports, two- and three-player championship turns, records, and the podium. Deploy the first full flow. |
| **3:15–4:15** | Playtest onboarding, tune motion and finger release, and polish game feedback. Review each teammate's standalone sport and merge it if the release buffer still fits. |
| **4:15–5:00** | Freeze features. Run the release checks, rehearse on the actual laptop, verify HTTPS and offline localhost, and capture the backup clip. If introductions shorten the session, move the freeze earlier and protect at least 30 minutes for integration, playtesting, and rehearsal. |

### Sprint teammate plan

**Deliverable.** A playable 100 m race against two computer runners. The player can sit or stand still, start a race, see place, elapsed time and speed, finish, and play again. Keep the camera at a fixed angle over the track and reuse the shared athlete visuals.

**Workspace.** Branch from `main` as `codex/sprint`. Own `src/sports/sprint/` and `tests/sprint.test.ts`. Add a Vite development entry in `src/sports/sprint/dev/index.html` and document how to open it at `/src/sports/sprint/dev/`. Use the shared `connectCamera`, `createCalibration`, and `createMotionTracker(profile, 'archery')` for a two-wrist pose stream. Supply fixtures or keyboard input from the standalone entry to develop without a camera.

**Motion interface.** Export `createStrideRecognizer(profile: Calibration)` from `motion.ts`. It exposes `update(frame: MotionFrame): Stride | null` and `reset(): void`. Define `Stride` as `{ side: Side; tMs: number }`. Keep the recognizer independent of React and the race.

1. Track a low point and an armed flag for each wrist. Emit a candidate when a wrist rises by at least **32% of the calibrated swing range** and its upward velocity is at least **45% of the calibrated sweep speed**. After a candidate, require a fall of at least **20% of the swing range** before that wrist can produce another. If both wrists qualify in one frame, consider the faster wrist first.
2. Accept alternating sides **120–650 ms** apart. Ignore same-side and too-fast candidates. A gap over 650 ms clears the cadence window, and the next candidate starts a new sequence. On a missing wrist, stale frame, or non-ready tracking state, clear both wrist detectors and wait for ready tracking.
3. Map **A** to left and **D** to right on keydown. Ignore OS repeats and process key strides with the same timing and alternation rules. Reset the sequence at countdown completion, on input change, and on restart.

**Race interface.** Export `createSprintRace()` from `race.ts`. It exposes `acceptStride(stride: Stride)`, `step(): void` for one 1/60-second update, and `snapshot()` with elapsed time, each runner's distance and speed, player place, and completed finish times. Countdown belongs to the UI, with the race clock starting at **Go**.

- Estimate cadence from the mean of the most recent four valid stride gaps. Use 1.6 strides/s after the first valid stride so input has an immediate visible effect. Decay target speed to zero after 700 ms with no valid stride. Compute target speed as `min(10.9, 2.65 * cadence)` m/s. Limit acceleration to 4.6 m/s² and deceleration to 5.4 m/s².
- Give rivals target speeds of 7.8 and 8.55 m/s, with reactions at 0.18 and 0.28 seconds. Use the same acceleration limit. Integrate distance once per step and interpolate crossing time within the step when a runner reaches 100 m. Clamp finished runners to the finish line. Show current position by distance while running and rank by finish time after crossing. Times within 0.01 seconds share a place.
- While tracking recovers, let the race clock continue and let the player coast and slow down. At the player finish, freeze their elapsed time and result. Let **Play Again** reset the race and gesture history. The arcade integration will save the player's lowest completed time.

**Scene and flow.** Build `SprintScene.tsx` with three parallel lanes, visible starting and finish lines, a player avatar in the middle lane, and the rivals in the outer lanes. Show a 3–2–1 countdown, then display place, elapsed seconds, and speed at the edges. Use **Ready**, **Finish**, and **Play Again** as the standalone flow.

**Review and integration.** Test alternating versus same-side motion, a held high wrist, 119/120 and 650/651 ms gaps, occlusion, and both 15 and 20 Hz input. Replay one deterministic stride sequence twice and check identical finishing time and place. Verify that a seated first-time player and a keyboard player can each finish. Merge as an individual sport first. The core integrator adds the arcade card and lowest-time record, then verifies the Bowling → Archery championship before considering Sprint for the event order.

### Boxing teammate plan

**Deliverable.** One 30-second arcade round against a computer-controlled athlete, with health, readable opponent windups, and a win, loss, or draw. Players use compact air gestures in place. Use the shared avatars and a fixed ring camera.

**Workspace.** Branch from `main` as `codex/boxing`. Own `src/sports/boxing/` and `tests/boxing.test.ts`. Add a Vite development entry in `src/sports/boxing/dev/index.html` available at `/src/sports/boxing/dev/`. Use the shared `connectCamera`, calibration and two-wrist tracker. Build the keyboard-controlled match and standalone preview before tuning webcam gestures.

**Motion interface.** Export `createBoxingRecognizer(profile: Calibration)` from `motion.ts`. It exposes `update(frame: MotionFrame)` returning `{ guard: boolean; action: BoxingAction | null }` and `reset()` for each restart or handoff. Each `BoxingAction` carries a timestamp and either `{ type: 'punch'; side: Side }` or `{ type: 'dodge'; side: Side }`. Treat guard as a continuous state.

1. Capture a relaxed guard reference for both wrists and the shoulder line after 300 ms of steady, ready tracking. For one virtual punch, require a wrist to leave its reference by at least **38% of the calibrated swing range** at **65% of the calibrated sweep speed**. Rearm that wrist after it returns within 16% of its reference range. If both wrists qualify, emit the faster side as the single action.
2. Set guard when both wrists remain near their raised shoulder-relative reference positions for 120 ms. Use a tolerance of 25% of the calibrated swing range and clear guard when either wrist leaves. Detect a dodge when the shoulder line tilts at least 9° from its neutral reference for two fresh samples. Rearm within 4° of neutral. Give dodge priority over punch when both qualify.
3. Clear guard and pending actions on a stale frame, missing required joints, or loss of tracking. Acquire a fresh neutral reference before accepting input again. Map **Space** to virtual punch, **hold Shift** to guard, and **Left/Right** to dodge. Ignore key repeats for one-shot actions.

**Match interface.** Export `createBoxingMatch(seed: number)` from `match.ts`. It exposes `setGuard(value: boolean)`, `acceptAction(action: BoxingAction)`, `step(): void` at 60 Hz, and `snapshot()` with clock, both health values, animation phases, and the terminal result. Use the seed for a reproducible sequence of opponent windup sides.

- Start both at 100 health at **Go**. An accepted player punch scores after 0.12 seconds and locks new actions for 0.45 seconds from launch. A virtual player hit removes 11 opponent health. A dodge lasts 0.24 seconds and locks new actions for 0.38 seconds. Guard applies while held outside a punch or dodge.
- The rival waits 0.95 seconds, telegraphs an attack for 0.55 seconds, resolves one contact, then recovers for 0.70 seconds. At contact, an active dodge takes zero damage, guard takes 4 damage, and an unguarded hit takes 14. Resolve both sides using the state at the start of the tick so simultaneous zero health can result in a draw.
- End on zero health or at 30 seconds. The higher remaining health wins at timeout, and equal health draws. Clamp health at zero and freeze the terminal result. Respect tracking loss immediately for new actions and guard, while a committed animation completes.

**Scene and flow.** Build `BoxingScene.tsx` with one ring, a camera behind the player, both avatars in view, and health and time along the top. Use distinct poses and color cues for rival windup, guard, dodge, and virtual impact. Show the controls before a 3–2–1 countdown. Show the result and **Play Again** after the round.

**Review and integration.** Test a held punch, return-to-neutral rearming, guard onset and release, dodge reset, tracking interruptions during windup, damage in all three defensive states, timeout, and simultaneous zero health. Verify a full keyboard match and a full webcam match from a fixed stance. The core integrator adds a standalone Boxing card after the shared arcade and championship pass regression checks.

### Enhancements and cut order

- **Instant Replay.** Buffer up to four seconds of skeletal landmarks and simulation transforms in memory. Save the last strike or bullseye highlight for slow-motion playback from the result screen, then discard it when the player leaves the session.
- **Commentary.** Trigger short prewritten lines from actual gameplay events, with optional local speech and a cooldown. Pursue online play after the local championship is complete.

If time slips, defer commentary and replay, then keep unverified teammate sports in their standalone previews. Drop open-hand tracking if it misses its timebox or live checks. Simplify particles, camera animation, and avatar detail before removing gameplay feedback. Protect Bowling, Archery, personalized controls, the local championship, and the demo buffer.

### Two-minute live demo

| Time | What the audience sees |
| --- | --- |
| **0:00–0:10** | “Remember Wii Sports? What if you didn’t need the Wii?” Open Motion Sports. |
| **0:10–0:35** | Invite a judge to choose an avatar and calibrate with the model already loaded. |
| **0:35–1:00** | The judge bowls. Let the ball path and pin impact show what the swing did. |
| **1:00–1:25** | Switch to Archery using the same profile. Show aiming, drawing, and releasing one arrow. |
| **1:25–2:00** | Show the podium from a completed rehearsal championship. Explain local vision, per-player calibration, and the two physics systems after the audience has played. |

Record a short backup clip of the virtual game view, HUD, audio, and podium with the webcam preview hidden. Rehearse switching to the clip or the prepared localhost build if the venue camera or network fails.

## Verification and release criteria

### Gesture recognition and camera recovery

Use Vitest with timestamped synthetic frames at 15 and 20 Hz. Cover both dominant hands, different reach and swing ranges, jitter, repeated motion, occlusion, stale frames, and reacquisition. Verify a full backswing with no release, slow and fast forward swings, a new aim between the first and second delivery, and a thumb-and-index release with the other fingers curled. Test that a different person entering the camera view during handoff cannot launch until the next player confirms readiness.

On the judging laptop, have three people try ten rolls and ten arrows each, including seated play and a left-handed profile. Require **at least nine single launches out of ten per person per sport** and **zero launches during a 30-second idle and occlusion check**. Verify permission denied, unavailable camera, and retry. Finish a match through keyboard fallback.

### Physics, scoring, and championship

Test known ball paths, straight and hooked paths, gutters, real pin cascades, rack persistence, and tenth-frame fill balls. Check one score recap per completed frame. Test arrow power, ring boundaries, misses, and exactly three scored arrows. Complete a two-player and a three-player championship through the podium, including a tie, rematch, and record reload.

### Onboarding, performance, and delivery

- Time three first-time players from title to first launch, excluding only the measured initial model download. Target **30 seconds or less** and record whether each person can finish a round using the on-screen tutorial alone.
- Switch between corner, split, and hidden views during both sports. Verify the 3D view and webcam share space evenly in split mode and that the score and attempt continue through the change.
- Aim for **60 FPS**. Use **45 median FPS** and **under 150 ms at the 95th percentile from a qualifying camera sample to its visible response** as demo-laptop release checks. Measure during both sports. If performance slips, reduce pixel ratio and effects, then try a 15 Hz inference cap and rerun gesture tests.
- Run `npm ci`, `npm test`, and `npm run build`. Verify the Vercel HTTPS page in a fresh Chrome profile and the built app on localhost with Wi-Fi off. Check that completed scores are the only gameplay data persisted and that the backup clip contains only the virtual view.

Use desktop Chrome on the judging laptop as the primary target. The timings and accuracy numbers are acceptance targets to measure during implementation.
