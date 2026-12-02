# Motion Sports

**Your body. Your controller.**

A Wii Sports–style webcam arcade: pick your Mii, then play bright outdoor sports.

## Games

| Sport | Controls |
| --- | --- |
| **Sprint** | Full-body run in place (legs required) · 200 m |
| **Tennis** | Wii-style court · lean + swing · 2P claim |
| **Baseball** | You are the batter · timing swing · perfect = home run |
| **Bowling** | You are the bowler · aim + swing to roll |
| **Table Tennis** | 3D paddles · wrist aim · paddle hit SFX |
| **Adventure Run** | Jump, lean, and duck |

No soccer on this plaza branch — sports match the main lineup, plus Baseball and Bowling.

## Features

- **Character select** on the plaza
- **Role banners** so you always know who you are (batter, bowler, near paddle, …)
- **Arcade SFX** — paddle hits, bat cracks, pin crashes, villager-style action voices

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
