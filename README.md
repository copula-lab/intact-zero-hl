# intact-zero-hl

**[Live Interactive Demo (MuJoCo WASM)](https://intact-zero-hl.public-pages.copulaai.com/)**

A **5,071-byte pure-Python policy** (`sim/policy.py`) solving **5 contact-driven bimanual AgileX PiPER tasks** in **MuJoCo 4.2.0** — no neural networks, no gradient descent, no demonstration data.

Built by **Copula Lab** with **GPT-6.3 Astra** in response to [Jiayi Weng's *Beating Neural Nets with Code*](https://trinkle23897.github.io/beating-neural-nets/) (Heuristic Learning), inspired by [RoboParty's INTACT-Zero](https://roboparty.github.io/INTACT-Zero/).

## Cube experiments

[Scramble and solve all six faces](https://intact-zero-hl.public-pages.copulaai.com/#lab?task=rubiks_turn&cube=solve&seed=1587314219&depth=3&mix=1) · [Source and headless reproduction](experiments/cube/) · [Original policy and test records](eval/baseline/)

The Python benchmark measures one supported right-layer turn. The updated policy reads the cube’s XYZ position, aligns the wrists before closing and retracts relative to the measured center. The previous version used fixed world coordinates for this task.

The separate browser experiment uses a tabletop cube, two PiPER arms, six passive hinges and a discrete 54-sticker model. Choose a short scramble or let the arms scramble first. The solver searches from the sticker layout. It accepts each turn only after measured travel under contact. This experiment is outside the compact controller and the scores below.

## Results

All held-out seeds (`500` per task, drawn from `[2^32, 2^53)`) were frozen in [`eval/plan.json`](eval/plan.json) with SHA-256 hashes before running any trial.

| Task | Held-Out Passed | Warnings | Worst Final Error |
| --- | ---: | ---: | ---: |
| `jepa_arrange` (shuffled letters) | `500 / 500` | `0` | `1.180 mm` |
| `jepa_perturb` (mid-run displacement) | `500 / 500` | `0` | `1.193 mm` |
| `marker_insert` (2 upright markers in cup) | `500 / 500` | `0` | `0.205 mm` |
| `airpods_insert` (right earbud in case) | `499 / 500` | `0` | `0.447 mm` |
| `rubiks_turn` (90° right-layer turn) | `500 / 500` | `0` | `1.305 mm` |
| **Total** | **`2,499 / 2,500`** | **`0`** | — |

The single miss on the new plan was an earbud yaw error of 3.5716° on seed `4872946492012544` (limit 0.06 rad, about 3.44°). The original policy also misses that seed. The [original report](eval/baseline/summary.json) used different seeds.

In a separate [paired placement test](eval/positions.json) we translated the cube and stand together by 25 mm horizontally and varied their elevation by up to 8 mm. Measured pickup passed 32/32 starts. Substituting the same fixed input pose for every start passed 0/32 with the same goals and evaluator. These are development checks outside the held-out set.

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
wc -c sim/policy.py                                                # 5071 bytes
python sim/eval.py --trials 10 --output /tmp/quick.json            # 10 seeds × 5 tasks
python sim/eval.py --task jepa_perturb --word COPULA --trials 5 --output /tmp/copula.json
```

Replay the frozen plan with hash verification or sample fresh seeds.

```bash
python eval/holdout.py --replay eval/plan.json --out /tmp/holdout-replay
python eval/holdout.py --out /tmp/holdout-fresh
python eval/cube_positions.py /tmp/positions.json

# Reproduce the recorded miss. This command returns a nonzero status.
python sim/eval.py --task airpods_insert --seed 4872946492012544 --trials 1 --output /tmp/earbud-miss.json
```

## Evaluator & Physical Constraints

- **Rigid-body contact** runs at `2 ms` (`500 Hz`). All object motion comes from contacts and gravity.
- **Strict failure checks** (`sim/eval.py`): any MuJoCo solver warning, non-finite state, or inter-arm collision fails the trial immediately.
- **Verified grasp & settle**: lifts require positive normal force from both opposing fingers; perturbed blocks discard prior credit; every trial ends with open grippers (`≥ 113 mm` clearance) and `0.35 s` (`175` steps) of settled stability.

## Repository Layout

```text
├── sim/
│   ├── policy.py        # 5,071 B multi-task heuristic controller (all 5 tasks)
│   ├── env.py           # Dual-arm AgileX PiPER MuJoCo workcell builder
│   ├── eval.py          # Contact/warning/settle evaluator
│   └── letters.py       # A–Z 3D stroke collision geometry
├── eval/
│   ├── holdout.py       # SHA-256 verified 2,500-seed holdout runner
│   ├── plan.json        # Frozen held-out seeds & file hashes
│   ├── summary.json     # Current report
│   ├── cube_positions.py # Measured and fixed pose comparison
│   └── baseline/        # Original policy, frozen plan and report
├── experiments/cube/    # Six-face MuJoCo WASM experiment
├── assets/agilex_piper/ # Official MuJoCo Menagerie PiPER MJCF & MIT license
├── requirements.txt
└── LICENSE
```

## Scope & Limitations

- **Simulation only**: results apply to these reconstructed MuJoCo workcells; no physical hardware sim-to-real transfer is claimed.
- **State input**: `sim/policy.py` reads simulated joint states, object poses, targets, and the first local stroke of each letter (workcell builder, evaluator, and stroke table are outside the 5,071 B policy count).
- **Simplified task setups**: both arms are AgileX PiPER (original earbud demo uses Luna V3), and the scored cube sits on a stand with one rotatable right layer (`−90° → 0°`).

## License & Credits

- Code licensed under [MIT](LICENSE).
- AgileX PiPER MJCF adapted from Google DeepMind's [`mujoco_menagerie`](https://github.com/google-deepmind/mujoco_menagerie/tree/main/agilex_piper) ([MIT License](assets/agilex_piper/LICENSE)).
- Inspired by [Jiayi Weng's Heuristic Learning](https://trinkle23897.github.io/beating-neural-nets/) and [INTACT-Zero](https://roboparty.github.io/INTACT-Zero/).
