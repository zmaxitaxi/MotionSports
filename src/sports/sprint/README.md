# Sprint

Playable 100 m race against two computer runners. Pump your arms (or press **A** / **D**) to run.

## Play on your Mac

From the repo root on branch `codex/sprint`:

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:5179](http://127.0.0.1:5179) in Chrome → **Ready** → alternate **A** and **D**.

Standalone Vite entry: `/src/sports/sprint/dev/`

```sh
npm test
npm run build
```

## Files

| File | Role |
| --- | --- |
| `motion.ts` | Wrist / keyboard stride recognizer |
| `race.ts` | 100 m simulation + rivals |
| `SprintScene.tsx` | 3D track + athletes |
| `SprintApp.tsx` | Ready → countdown → race → finish |
| `dev/` | Standalone preview entry |
| `tests/sprint.test.ts` | Plan edge-case coverage |
