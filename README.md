# intact-zero-hl

**[Live Interactive Demo (MuJoCo WASM)](https://intact-zero-hl.public-pages.copulaai.com/)**

A **5,081-byte pure-Python policy** (`sim/policy.py`) solving **5 contact-driven bimanual AgileX PiPER tasks** in **MuJoCo 4.2.0** — no neural networks, no gradient descent, no demonstration data.

Built by **[Copula Lab](https://www.copulalab.com/)** with **GPT-6.3 Astra** in response to [Jiayi Weng's *Beating Neural Nets with Code*](https://trinkle23897.github.io/beating-neural-nets/) (Heuristic Learning), inspired by [RoboParty's INTACT-Zero](https://roboparty.github.io/INTACT-Zero/).

## What changed when we moved the cube?

The scored task is a single 90° turn on a stand. In [the original evaluation](https://x.com/Trinkle23897/status/2138156935421755597), the fixed pickup failed when the cube moved. The current [Python policy](sim/policy.py) plans the grasp from the measured XYZ. After gripping, both hands move halfway toward the supplied target before the turn. This keeps the cube near its initial position during the turn and close to the target after release. Both tolerances remain 4 mm. The evaluator, geometry and contact settings are unchanged.

We compared three policies on [the same 200 development starts](eval/fixed_stand.json). Only the cube moved an extra 5 mm in a random horizontal direction. We used these cases to develop the centering step and excluded them from both sets below.

| Version | What the hands did | Passed |
| --- | --- | ---: |
| [Original, 5,099 bytes](eval/baseline/) | Grasped at fixed coordinates | 33 / 200 |
| [Measured, 5,071 bytes](eval/measured/) | Grasped at the observed position and turned there | 1 / 200 |
| [Current, 5,081 bytes](sim/policy.py) | Grasped at the observed position and moved toward the support center | 200 / 200 |

Finding the cube alone was insufficient. The second policy often left it outside the target tolerance, and the turning layer could catch the edge of the stand. In a separate [translated fixture test](eval/positions.json), moving the stand, cube and goal together by 25 mm horizontally and up to 8 mm vertically passed 32/32 with observed pickup and 0/32 with the same constant pose substituted on every start.

## Independent tests

We froze the policy and drew two disjoint sets of 500 fresh starts per task. The [standard plan](eval/plan.json) uses the original randomization. The [shifted plan](eval/shifted/plan.json) adds 5 mm to **each loose item's** starting position in an independently sampled horizontal direction before compilation. The stand, cup, case and targets stay where the original scene put them. The disturbance task still includes a mid-run push. These are local tests with a defined displacement, independent of any external grader.

| Task | [Standard](eval/summary.json) | [Extra 5 mm](eval/shifted/summary.json) |
| --- | ---: | ---: |
| Arrange JEPA | 500 / 500 | 500 / 500 |
| Recover JEPA after a push | 500 / 500 | 500 / 500 |
| Insert two markers | 500 / 500 | 500 / 500 |
| Seat one earbud | 500 / 500 | 500 / 500 |
| Turn the right layer 90° | 500 / 500 | 500 / 500 |

No solver warnings were recorded. The [reproduction kit](https://intact-zero-hl.public-pages.copulaai.com/lab/reproduce.zip) contains all individual records in `verification/full-cube/centered/records`. Results apply to these distributions and simulated state inputs.

## Overlapping letters in the Playground

Drag a loose letter directly onto another, even while paused. The robot holds still until the letter settles. [20 quick-release tests](experiments/letters/drops.json) check the contact forces and the final layout. Drag a marker, the loose earbud or the cube to change its start and restart the same seed. **Cube** opens the six-face experiment.

[Try A stacked on P](https://intact-zero-hl.public-pages.copulaai.com/#lab?task=jepa_arrange&word=JEPA&seed=3632321&mode=rgb&stack=1) or [replay the mouse test](experiments/letters/). The robot checks fresh RGB views, moves the upper letter aside and finds the hidden one again. This unscored extension uses two extra cameras. The compact policies and their published evaluations are unchanged.

## Separate tabletop experiment

[Replay the filmed scramble and solve](https://intact-zero-hl.public-pages.copulaai.com/#lab?task=rubiks_turn&cube=solve&seed=2429992&depth=5&mix=1&pose=-0.025%2C-0.025%2C0.10471975511965977) · [Source and headless tests](experiments/cube/)

The arms scramble a tabletop cube, release it and solve from its 54 stickers. The controller observes the pose again before every pickup. Six passive hinges, simplified contact pads and discrete sticker permutations model the cube. The search supports up to eight moves. This experiment uses additional code outside the 5 KB policy and both result columns.

## Quick Start

Use Python 3.12 on CPU.

```bash
git clone https://github.com/copula-lab/intact-zero-hl.git
cd intact-zero-hl
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

Test the default tasks or choose a word of two to six uppercase letters.

```bash
wc -c sim/policy.py                                                # 5081 bytes
python sim/eval.py --trials 10 --output /tmp/quick.json            # 10 seeds × 5 tasks
python sim/eval.py --task jepa_perturb --word COPULA --trials 5 --output /tmp/copula.json
```

Replay the frozen plan with hash verification or sample fresh seeds.

```bash
python eval/holdout.py --replay eval/plan.json --out /tmp/holdout-replay
python eval/holdout.py --out /tmp/holdout-fresh
python eval/shifted.py --replay eval/shifted/plan.json --out /tmp/shifted-replay
python eval/shifted.py --out /tmp/shifted-fresh
python eval/fixed_stand.py /tmp/development.json
python eval/cube_positions.py /tmp/positions.json

# Reproduce a previous earbud miss. This command returns a nonzero status.
python sim/eval.py --task airpods_insert --seed 4872946492012544 --trials 1 --output /tmp/earbud-miss.json
```

## Evaluator & Physical Constraints

- **Rigid-body contact** runs at `2 ms` (`500 Hz`). All object motion comes from contacts and gravity.
- The [evaluator](sim/eval.py) rejects solver warnings, non-finite states and inter-arm collisions.
- Both opposing fingers must make contact. Perturbed blocks lose earlier grasp credit. The evaluator checks open grippers, at least 65 mm of clearance and 0.35 s of settling.

## Repository Layout

```text
├── sim/
│   ├── policy.py        # 5,081 B multi-task heuristic controller (all 5 tasks)
│   ├── env.py           # Dual-arm AgileX PiPER MuJoCo workcell builder
│   ├── eval.py          # Contact/warning/settle evaluator
│   └── letters.py       # A–Z 3D stroke collision geometry
├── eval/
│   ├── holdout.py       # SHA-256 verified 2,500-seed holdout runner
│   ├── plan.json        # Frozen held-out seeds & file hashes
│   ├── summary.json     # Current standard report
│   ├── shifted.py       # Extra random offsets for all five tasks
│   ├── shifted/         # Shifted plan and results
│   ├── fixed_stand.py   # Paired comparison on development starts
│   ├── cube_positions.py # Measured and fixed pose comparison
│   ├── measured/        # Previous observed-position controller and results
│   └── baseline/        # Original policy, frozen plan and report
├── experiments/letters/ # RGB stack recovery and browser tests
├── experiments/cube/    # Six-face MuJoCo WASM experiment
├── assets/agilex_piper/ # Official MuJoCo Menagerie PiPER MJCF & MIT license
├── requirements.txt
└── LICENSE
```

## Scope & Limitations

- The results cover reconstructed MuJoCo workcells. No real hardware was tested.
- `sim/policy.py` reads simulated joint states, object poses, targets, and the first local stroke of each letter (workcell builder, evaluator, and stroke table are outside the 5,081 B policy count).
- Both arms are AgileX PiPER (original earbud demo uses Luna V3), and the scored cube sits on a stand with one rotatable right layer (`−90° → 0°`).

## License & Credits

- Code licensed under [MIT](LICENSE).
- AgileX PiPER MJCF adapted from Google DeepMind's [`mujoco_menagerie`](https://github.com/google-deepmind/mujoco_menagerie/tree/main/agilex_piper) ([MIT License](assets/agilex_piper/LICENSE)).
- Inspired by [Jiayi Weng's Heuristic Learning](https://trinkle23897.github.io/beating-neural-nets/) and [INTACT-Zero](https://roboparty.github.io/INTACT-Zero/).
