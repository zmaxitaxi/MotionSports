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
| **Boxing** | A 30-second bout with webcam footwork and guard. Use WASD, Space, Shift, and Left/Right in keyboard mode. |
| **Baseball** | Eight pitches. Swing across your body with your batting hand, or press Space in the timing zone. |

## Play on your Mac

```sh
git clone https://github.com/zmaxitaxi/MotionSports.git
cd MotionSports
git switch main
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

Start from `main`. Sports Plaza games live in `src/sports/`. Bowling, Archery, Baseball, Boxing, and Championship share `/core/`. The Arcade uses the shared camera setup and player avatars. The original Boxing development entry is at `/src/sports/boxing/dev/`.

## Camera arcade

[Play the Motion Sports arcade](https://motion-sports-ebon.vercel.app/core/)

Open **Boxing**, **Baseball**, or **Bowling, Archery & Championship** from Sports Plaza. Choose an avatar and batting hand during setup. Bowling and Archery guide you into the starting pose with a hand outline.

- **Bowling.** Play ten frames with standard strike and spare scoring. Aim for five seconds, hold inside the ring, then swing back and forward to roll. Snap your wrist left or right at release to hook the ball, or use **A** and **D** in keyboard mode. After each frame, the camera faces your avatar and shows a bowling scorecard with strike and spare callouts.
- **Archery.** Match your drawing wrist to the outline. Aim with one hand while pinching your thumb and index finger on the other hand and drawing back. When the grip locks, separate your thumb and index finger to shoot.
- **Baseball.** Set your batting hand to the side and swing across as the pitch approaches. The ball camera follows hits toward the outfield and fences.
- **Boxing.** The fighters face each other as they move. The aerial camera follows your translucent athlete through the bout. Move either hand to punch and hold one wrist with your other hand to guard.
- **Camera view.** Choose Corner, Split screen, or Hide camera during a game. Visible previews draw the tracked body joints and the drawing hand when Archery recognizes it.

The plan includes the shared motion interfaces, the Sprint and Boxing workstreams, and the release checks. [Motion Sports plan](./PLAN.md)
