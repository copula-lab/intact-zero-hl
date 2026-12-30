# Six-face tabletop experiment

[Start scrambled](https://intact-zero-hl.public-pages.copulaai.com/#lab?task=rubiks_turn&cube=solve&depth=5&seed=1587314219) · [Have the arms scramble first](https://intact-zero-hl.public-pages.copula.cc/#lab?task=rubiks_turn&cube=solve&depth=3&mix=1&seed=1587314219) · [Browser source kit](https://intact-zero-hl.public-pages.copulaai.com/lab/reproduce.zip)

This directory runs the same MuJoCo WASM workcell, search and controller headlessly. The 5 KB policy budget and single-layer benchmark exclude this separate experiment. It uses exact simulated state. No camera-based sticker recognition or hardware transfer has been tested.

## Run

Use Node 22.23 or compatible, from this directory.

```sh
npm ci
node run-cube.mjs 5 1587314219 solve
node run-cube.mjs 3 1587314219 mix 20 -12 4
npm test
node test-solve.mjs /tmp/cube-trials.json
node test-alignment.mjs /tmp/cube-alignment.json
```

Arguments are scramble length (3, 5 or 8), unsigned 32-bit seed, mode and optional initial X, Y and yaw in millimeters and degrees. The example starts at +20 mm, −12 mm and +4°. The browser's **Edit start** permits ±25 mm and ±6°. Default starts sample each horizontal coordinate within ±18 mm and yaw within ±0.04 radians. The motions use fixed mount calibration, local grasp offsets, waypoints and joint feedback. The planner remeasures the free body's pose before every pickup.

## What moves

- `solve` initializes the sticker layout with legal face turns before time zero. In `mix` the arms also perform the scramble, put the cube down, then solve from the resulting layout.
- [facelets.js](src/facelets.js) searches from the 54 stickers alone using bidirectional breadth-first search. A half turn counts as one move. The eight-move limit is for short scrambles. Standard U, R, F, D, L, B notation refers to the cube's original centers. A prime reverses a turn.
- [solve-cell.js](src/solve-cell.js) uses 14 robot position actuators. One arm holds the center while the other twists a layer. Whole-cube rolls and regrasping present other faces. The planner receives copies of observations.
- The 99 g free body uses six unpowered hinges with friction, center and edge contact patches, and a box envelope for table support. The grippers use narrow tips and 190 N/m finger drives with 10 N limits. Corner permutation is discrete. This reduced model omits mechanical interlocks, corner jamming and full finger-shank collision geometry. The display follows measured rotation between accepted turns.
- We sample loaded contacts every 10 ms. A turn requires at least 0.5 s with four fingertips engaged, more than 2 mN per tip, the cube above 70 mm, signed travel within 5% under contact and a final error below 0.022 radians. We reject arm collisions, warnings, nonfinite states, slip and incomplete releases. Success requires all six solid faces, a return to the table, less than 2° residual layer error and at least 0.30 s of quiet rest after release.

## Reproduction checks

[trials.json](trials.json) records 18 individual turns, eight placements at the editor boundaries and 24 seeded scrambles. Twelve of the seeded runs include the physical scramble. These 50 development checks completed 234 turns. Three separate fault injections supplied a constant pickup point, blocked wrist roll or held the turning gripper open. All three failed as intended. These regression checks cover the specified settings. They do not estimate success on arbitrary real cubes.

[Replay the angled pickup](https://intact-zero-hl.public-pages.copulaai.com/#lab?task=rubiks_turn&cube=solve&seed=2429992&depth=5&mix=1&pose=-0.025%2C-0.025%2C0.10471975511965977) at −25 mm on both axes and +6° yaw. The left wrist aligns to the measured face before the fingers close. At 0.72 s the projected jaw angle differed from the cube by 0.034°.

The [alignment test](test-alignment.mjs) samples the first side grip every 2 ms from 0.66 through 0.78 s. The [report](alignment.json) gives the peak angle error, maximum tangential pad offset, minimum finger load and a snapshot at 0.72 s. The grid crosses −25, 0 and +25 mm on both axes with −6°, 0° and +6°. Each of these 27 runs performs U and U′. Two more runs scramble and solve five moves at opposite extremes. Across these 29 runs the peak angle error was below 0.041° and both pads stayed loaded in the sampled interval. Hiding the orientation alone caused both negative controls to exceed 5°.

The workcell template in `src/scenes.json` is the PiPER subset used by the browser, derived from the [MuJoCo Menagerie model](../../assets/agilex_piper/piper.xml) under its [MIT license](../../assets/agilex_piper/LICENSE). The original supported cube is replaced in the XML before compilation.
