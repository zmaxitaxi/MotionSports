# Sprint

A 100 m race against two computer runners. Pump your arms (or press A / D) to run.

## Files
- `race.ts`: race simulation (speed from stride cadence, rivals, finish times, place)
- `motion.ts`: turns wrist movement or A/D key presses into strides
- `SprintScene.tsx`: race screen (coming once the starter app lands)
- `dev/index.html`: standalone test page at `/src/sports/sprint/dev/` (coming soon)

## Controls
- Camera: alternate raising your left and right wrist, like running arms
- Keyboard: alternate A (left) and D (right)
- Strides must alternate sides and come 120–650 ms apart to count

## Status
- [x] Race logic
- [x] Stride detection
- [ ] Tests (`tests/sprint.test.ts`)
- [ ] Scene and standalone dev page