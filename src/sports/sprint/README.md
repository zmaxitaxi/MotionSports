# Sprint

Wii Sports–flavored 200 m race. Webcam arm pumps (or **A** / **D**) drive your runner.

## Play

```sh
npm ci
npm run dev
```

Open the app → **Use webcam** → **Ready!** → pump both arms. Keyboard always works as a fallback.

## Files

| File | Role |
| --- | --- |
| `motion.ts` | Stride recognizer |
| `race.ts` | 200 m simulation |
| `SprintScene.tsx` / `Athlete.tsx` | Cartoon track + Mii-style runners |
| `SprintApp.tsx` | Webcam + keyboard race flow |
| `WebcamPreview.tsx` | Mirrored camera bubble |
| `../../motion/poseTracker.ts` | MediaPipe Pose → `MotionFrame` |
