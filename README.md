# Motion Sports

**Your body. Your controller.**

Wii Sports–style webcam games in the browser.

## Games

| Sport | Controls |
| --- | --- |
| **Sprint** | Arm pumps · 200 m · Solo / same-webcam 2P / Online |
| **Table Tennis** | 3D paddle aim · Solo or same-webcam face-off |
| **Tennis** | Wii-style court · lean + swing · Solo or same-webcam 2P |
| **Soccer** | Penalty shootout · kick with legs, dive with upper body |

## Same-webcam multiplayer

Stand **left = P1**, **right = P2** in the mirrored preview (blue / orange guides). Every sport supports this face-off mode. Keyboard fallbacks stay available (Sprint A/D vs J/L, etc.).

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
