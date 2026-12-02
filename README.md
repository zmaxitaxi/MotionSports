# Motion Sports

**Your body. Your controller.**

A Wii Sports–style webcam arcade: pick your Mii, set difficulty, then play bright outdoor sports — solo, score attack, tourney, or friend-code online.

## Games

| Sport | Controls |
| --- | --- |
| **Sprint** | Full-body run in place (legs required) · 200 m |
| **Tennis** | Wii-style court · lean + swing · AI scales with difficulty |
| **Baseball** | Righty batter · timing swing · challenge pitches get faster |
| **Basketball** | Pure shooting · hands-up set + wrist flick |
| **Bowling** | Aim + swing to roll |
| **Table Tennis** | 3D paddles · wrist aim · AI scales with difficulty |
| **Adventure Run** | Jump, lean, and duck |

## Modes

- **Difficulty** — Easy / Normal / Hard / Expert (pitch speed, AI, rim size)
- **Classic** vs **Score attack** — baseball heats up each pitch; basketball tightens
- **Tourney circuit** — Basketball → Baseball → Bowling, one combined high score
- **Online friend code** — host a room, share the 6-character code, race baseball or basketball score attacks over PeerJS

## Features

- **Character select** on the plaza
- **Role banners** so you always know who you are
- **Arcade SFX** — paddle hits, bat cracks, pin crashes, villager-style voices
- **Local high scores** saved in the browser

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
