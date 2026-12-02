# Motion Sports — Sprint

**Your body. Your controller.**

Wii Sports–style 100 m dash in the browser. Pump your arms on a webcam (or tap **A** / **D**) to race two computer runners.

## Play on your Mac

Use desktop Chrome and Node 22+.

```sh
git clone https://github.com/zmaxitaxi/MotionSports.git
cd MotionSports
git switch codex/sprint
npm ci
npm run dev
```

Open [http://127.0.0.1:5179](http://127.0.0.1:5179).

1. Click **Use webcam** and allow camera access  
2. Stand so your shoulders and wrists are visible  
3. Click **Ready!**  
4. Pump your arms like running in place (alternate left/right)  
5. Or fall back to **Play with keyboard** (**A** / **D**)

```sh
npm test
npm run build
```

The MediaPipe Pose Landmarker Lite model and WASM ship under `public/vision/`. Inference stays in the browser.

Full console plan: [PLAN.md](./PLAN.md).
