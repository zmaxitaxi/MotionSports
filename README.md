# Motion Sports

**Your body. Your controller.**

Webcam-powered browser arcade. This branch (`codex/sprint`) ships a **playable Sprint** minigame: race 100 m against two computer runners from your browser.

## Play on your Mac (browser)

Use Node 24 LTS (or current Node 22+) and desktop Chrome.

```sh
git clone https://github.com/zmaxitaxi/MotionSports.git
cd MotionSports
git switch codex/sprint
npm ci
npm run dev
```

Open [http://127.0.0.1:5179](http://127.0.0.1:5179).

1. Click **Ready**
2. Wait for the 3–2–1 countdown
3. Alternate **A** (left) and **D** (right) to stride
4. Finish the race, then **Play Again**

```sh
npm test
npm run build
```

The full console plan (Bowling, Archery, championship, Sprint/Boxing workstreams) lives in [PLAN.md](./PLAN.md).

## Team workflow

- **Teammate 1** owns [Sprint](./PLAN.md#sprint-teammate-plan) under `src/sports/sprint/` on `codex/sprint`.
- **Teammate 2** owns [Boxing](./PLAN.md#boxing-teammate-plan) under `src/sports/boxing/` on `codex/boxing`.
- **Core integration** owns Bowling, Archery, the championship, the shared motion contract, and arcade routing.

Sprint is playable standalone on this branch. When the shared scaffold lands on `main`, keep `src/sports/sprint/` and wire it into arcade routing.
