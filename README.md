# Motion Sports

**Your body. Your controller.**

A Wii Sports–style webcam arcade: pick your Mii, then play bright outdoor sports with motion controls.

## Games

| Sport | Controls |
| --- | --- |
| **Sprint** | Full-body run in place (legs required) · 200 m |
| **Table Tennis** | 3D paddle aim · wrist / keyboard |
| **Tennis** | Wii-style court · lean + swing · 2P claim |
| **Soccer** | Penalties · kick with legs · save with hands · clear YOU roles |
| **Baseball** | Timing swing · better timing = farther hit · perfect = home run |

## Features

- **Character select** — choose your Mii before you play
- **Role callouts** — Soccer and Baseball make it obvious whether you are batting, pitching, kicking, or keeping
- **Arcade SFX** — paddle hits, bat cracks, and villager-style action voices
- Keyboard fallbacks everywhere

Bowling / Archery championship core still lives on the [hosted build](https://motion-sports-ebon.vercel.app/) pending plaza merge.

## Play locally

```sh
git clone https://github.com/zmaxitaxi/MotionSports.git
cd MotionSports
git switch cursor/wii-sports-plaza-fdc2
npm ci
npm run dev
```

```sh
npm test
npm run build
```

## Branch

Use **`cursor/wii-sports-plaza-fdc2`** for this Wii Sports plaza build.
