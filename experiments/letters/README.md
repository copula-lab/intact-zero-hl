# Separating overlapping letters

[Try the stacked start](https://intact-zero-hl.public-pages.copulaai.com/#lab?task=jepa_arrange&word=JEPA&seed=3632321&mode=rgb&stack=1) · [Open the alternate host](https://intact-zero-hl.public-pages.copula.cc/#lab?task=jepa_arrange&word=JEPA&seed=3632321&mode=rgb&stack=1)

A [reported failure](https://x.com/_ChangYo_/status/2138182415785021835) showed two letters overlapping. A stale measurement could send the gripper back to the empty spot where a letter used to be. We tested the failure in two ways.

* The link above starts with J in place, E on the left and yellow A resting on red P. This is a reconstruction of the visible layout. The original seed and mouse path were unavailable. The fixture sets initial body poses before the first physics step. The controller receives neither the fixture flag nor the stacking order.
* The [mouse test](test-letter-drag.mjs) starts with an ordinary JEPA run. During the last placement, hold Shift and drag P aside and then under the descending A. Move E to the left. The test uses the browser's pointer and the Step button. The simulation moves the letters with a bounded horizontal force.

## Direct drag and drop

Press a loose letter on the Playground canvas and drag it. When the label reads **A on P**, releasing aims for a stack. Drag the top letter away to separate them. This works during a run, while paused and after completion. The robot holds its joint commands during the gesture. A paused run stays paused after the piece settles. Resuming lets the robot reobserve the scene. Moving a letter after completion starts a new interaction on the same table. Shift-drag keeps the earlier horizontal push while the simulation runs.

The [pointer](src/letter-hand.js) uses a bounded force to lift and carry the letter, even when the button is released before the first step. Near another letter, a [support check](src/letter-start.js) searches for a nearby patch under the upper letter's center of mass. The pointer can adjust its aim by up to 18 mm. Gravity and contact determine the final pose once released. Only the UI uses this geometry. It never supplies coordinates or stacking order to the robot.

[20 short drags](drops.json) check the four letters dropped on the table, all 12 ordered JEPA pairs and four pairs of identical letters at seed 3632321. With pointer forces off for over 200 ms, the test checks height, loaded contact, distance to the target and recovery. These are interaction tests. They do not count towards the benchmark.

In the other Playground tasks, dragging either marker, the loose earbud or the cube previews a new start. Release rebuilds the model at the new position within the editor limits. Seed, initial angle and cube scramble are preserved. **Edit start** also lets you rotate the pieces. The public website source and its UI tests are included in the reproduction kit.

## Matched mouse inputs

[Recorded UI observations](pointer.json) use seed 3632321 and simulated time. Both runs showed one letter in place and three visible tag pairs at 19.010 s.

| Build | At 32.798 s | Final state |
| --- | --- | --- |
| Previous | Attempting to grasp P at its old position, 2/4 placed | Timed out at 50 s, 2/4 |
| Playground with recovery | Returning after placing P, 3/4 placed | Released and settled at 37.890 s, 4/4 |

In a second stress test E also bumped J while A landed on P. Moving the more displaced neighbour first, with its destination clear, avoided another collision. All four letters settled by 42.520 s under the same 50 s limit.

The prepared layout skips the initial moves and finishes at 19.370 s on the tested browser. The two experiments have different starting conditions.

## What the controller sees

In the RGB Playground for Letters and Perturbation, [the camera rig](src/letter-camera.js) takes a top view and two angled RGB views with the arms clear. Open **Inspect** to see the top frame and the last two pickup checks. [The controller](src/letter-recovery.js) refreshes visible tag pairs before planning each new grasp. During motion it keeps tracking the current target through brief self-occlusion.

The angled views register on the normal tag plane. A shift of 6 mm between an angled view and the overhead image corresponds to 10 mm of elevation. If the visible letter sits on top, the robot adjusts the pickup height and moves it to its destination or a free temporary spot. It then measures the scene again. If the images are inconclusive or the fingers repeatedly close on air, the robot waits for a change. The page prompts the user to separate the pieces.

The controller uses RGB tag locations, known geometry and calibration, task instructions and the two robots' joint measurements. Depth, object IDs and simulated object poses stay outside the controller. The test harness reads poses and contact forces to verify what happened. This experiment adds cameras and code beyond the compact agent. It is unscored. The single-view Challenge, Python benchmark, recorded plans and previous results are unchanged.

## Reproduce

Use Node.js 22.23 and installed Google Chrome. From this directory run

```sh
npm ci
npm test -- runs
node test-hand.mjs runs/hand
node test-play-drag.mjs https://intact-zero-hl.public-pages.copulaai.com/ runs/play
node test-reposition.mjs https://intact-zero-hl.public-pages.copulaai.com/ runs/objects
node test-stack-ui.mjs https://intact-zero-hl.public-pages.copulaai.com/ runs/ui
node test-letter-drag.mjs https://intact-zero-hl.public-pages.copulaai.com/ runs/mouse
COLLISION=1 node test-letter-drag.mjs https://intact-zero-hl.public-pages.copulaai.com/ runs/collision
```

The first test uses a local Vite server and MuJoCo WASM. [Results](results.json) include 24 pairs in different orders and orientations, 10 drag cases, 12 offsets and rotations of P, the prepared layout, a temporary loss of both angled views, and four clear layouts. In each successful stack case, the test requires a lift of the upper letter with two loaded fingers and a settled finish with both grippers open. Two additional controls expect failure. A blank first frame must be rejected, and the original single-view controller must reproduce repeated empty closures and timeout on a stacked EE.

The browser checks accept a local build URL as well. Use `CHECK_LINKS=1` on the UI test to visit the two Copula Lab links. Use `ORIGINAL=1` on the mouse test only with a locally served copy of the previous site. The full web source is in the reproduction kit under Evaluation. The PiPER mesh comes from the [licensed robot model](../../assets/agilex_piper/LICENSE).

The experiment assumes calibrated cameras, tagged letters and a reachable tabletop. Severe occlusion, a jam or continued dragging can require manual separation or exhaust the 50 s limit. These runs cover specific simulated conditions.
