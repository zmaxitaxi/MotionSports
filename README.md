# Motion Sports

**Your body. Your controller.**

Wii Sports–style webcam games in the browser.

## Games

| Sport | Controls |
| --- | --- |
| **Sprint** | Arm pumps (or A/D) · 100 m race |
| **Ping Pong** | Wrist up/down (or W/S) · first to 7 |
| **Tennis** | Lean + wrist flick (or A/D + Space) · first to 4 |
| **Adventure Run** | Lean to change lanes, arms up / Space to jump |

## Play on your Mac

```sh
git clone https://github.com/zmaxitaxi/MotionSports.git
cd MotionSports
git switch codex/sprint
npm ci
npm run dev
```

Open [http://127.0.0.1:5179](http://127.0.0.1:5179) in Chrome. Pick a sport from **Sports Plaza**.

If no webcam is available, choose **Keyboard** / **Play with keyboard**.

```sh
npm test
npm run build
```

## Next: multiplayer (not built yet)

Two paths we can add after these solo games feel solid:

1. **Same computer** — hot-seat or split webcam / two keyboard profiles taking turns (or split-paddle for Ping Pong with W/S vs arrows).
2. **Different computers** — lightweight WebRTC or a small room server syncing match state; each player keeps local pose inference and only shares paddle/avatar inputs + scores.

Prefer shipping fun solo loops first, then layer same-Mac multiplayer before online rooms.
