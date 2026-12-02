# Motion Sports

**Your body. Your controller.**

Wii Sports–style webcam games in the browser.

## Games

| Sport | Controls |
| --- | --- |
| **Sprint** | Full-body run in place (legs required) · 200 m · Solo / same-webcam 2P / Online |
| **Table Tennis** | 3D paddle aim · Solo or same-webcam face-off |
| **Tennis** | Wii-style court · split-screen 2P with Kinect-style hand-raise claim |
| **Soccer** | Penalty shootout · aim/kick with legs · dive & catch with hands |

## Same-webcam multiplayer

**Tennis 2P** uses Kinect-style setup: P1 raises a hand to lock the blue Mii, then P2 raises a hand for orange. Identities stay locked (not raw left/right sorting), movement is relative to each player’s claim spot, and the match is **split screen** (P1 / P2 cameras).

Other sports still support shared-camera face-off. Keyboard fallbacks stay available.

## Play on your Mac

```sh
git clone https://github.com/zmaxitaxi/MotionSports.git
cd MotionSports
git switch cursor/motion-sports-arcade-fdc2
npm ci
npm run dev
```

```sh
npm test
npm run build
```

## Branch for collaborators

Use **`cursor/motion-sports-arcade-fdc2`**.
