# Sprint

Wii Sports–flavored 200 m race. Full-body webcam strides from **leg lifts only** — hand pumps alone do not count (keyboard **A** / **D** still works).

## Play

```sh
npm ci
npm run dev
```

Open the app → **Use webcam** → **Ready!** → step back so legs are visible, then run in place. Keyboard always works as a fallback.

## Files

| File | Role |
| --- | --- |
| `motion.ts` | Stride recognizer |
| `race.ts` | 200 m simulation |
| `SprintScene.tsx` / `Athlete.tsx` | Cartoon track + Mii-style runners |
| `SprintApp.tsx` | Webcam + keyboard race flow |
| `WebcamPreview.tsx` | Mirrored camera bubble |
| `../../motion/poseTracker.ts` | MediaPipe Pose → `MotionFrame` |
