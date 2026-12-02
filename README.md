# Motion Sports

**Your body. Your controller.**

Wii Sports–style webcam games in the browser.

## Games

| Sport | Controls |
| --- | --- |
| **Sprint** | Arm pumps (or A/D) · 200 m · Solo / Same-Mac 2P / Online |
| **Table Tennis** | 3D table + paddle · wrist aims (or WASD) · first to 7 |
| **Tennis** | Wii-style 3D court · lean + swing (or A/D + Space) · first to 4 |
| **Adventure Run** | Full-body jump / lean / duck (or Space / A-D / S) |

## Play on your Mac

```sh
git clone https://github.com/zmaxitaxi/MotionSports.git
cd MotionSports
git switch cursor/motion-sports-arcade-fdc2
npm ci
npm run dev
```

Open [http://127.0.0.1:5179](http://127.0.0.1:5179) in Chrome. Pick a sport from **Sports Plaza**.

If no webcam is available, choose **Keyboard**.

```sh
npm test
npm run build
```

## Sprint multiplayer

Inside **Sprint**, pick a play style:

1. **Solo** — you vs two CPU runners (webcam or **A** / **D**).
2. **Same Mac 2P** — P1 uses webcam or **A** / **D**; P2 uses **J** / **L** on the same keyboard.
3. **Online** — host gets a 6-character room code; the friend joins on another computer. Each browser keeps local pose / keyboard input and only syncs strides + race state over PeerJS (WebRTC).

Mute lives on the Sprint screen. Best solo finish time is stored in `localStorage`.

## Branch for collaborators

Use **`cursor/motion-sports-arcade-fdc2`** as the shared working branch for this arcade build.
