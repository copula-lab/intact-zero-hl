# intact-zero-hl

**[Live Interactive Demo (MuJoCo WASM)](https://intact-zero-hl.public-pages.copulaai.com/)**

A **5,099-byte pure-Python policy** (`sim/policy.py`) solving **5 contact-driven bimanual AgileX PiPER tasks** in **MuJoCo 4.2.0** — no neural networks, no gradient descent, no demonstration data.

Built by **Copula Lab** with **GPT-6.3 Astra** in response to [Jiayi Weng's *Beating Neural Nets with Code*](https://trinkle23897.github.io/beating-neural-nets/) (Heuristic Learning), inspired by [RoboParty's INTACT-Zero](https://roboparty.github.io/INTACT-Zero/).

## Results

All held-out seeds (`500` per task, drawn from `[2^32, 2^53)`) were frozen in [`eval/plan.json`](eval/plan.json) with SHA-256 hashes before running any trial.

| Task | Held-Out Passed | Warnings | Worst Final Error |
| --- | ---: | ---: | ---: |
| `jepa_arrange` (shuffled letters) | `500 / 500` | `0` | `1.175 mm` |
| `jepa_perturb` (mid-run displacement) | `500 / 500` | `0` | `1.232 mm` |
| `marker_insert` (2 upright markers in cup) | `500 / 500` | `0` | `0.198 mm` |
| `airpods_insert` (right earbud in case) | `500 / 500` | `0` | `0.465 mm` |
| `rubiks_turn` (90° right-layer turn) | `500 / 500` | `0` | `0.987 mm` |
| **Total** | **`2,500 / 2,500`** | **`0`** | — |

## Quick Start

Requires Python 3.12 (CPU only, no GPU):

```bash
git clone https://github.com/copula-lab/intact-zero-hl.git
cd intact-zero-hl
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

Run a quick check or test custom words (`2–6` letters `A–Z`):

```bash
wc -c sim/policy.py                                                # 5099 bytes
python sim/eval.py --trials 10 --output /tmp/quick.json            # 10 seeds × 5 tasks
python sim/eval.py --task jepa_perturb --word COPULA --trials 5 --output /tmp/copula.json
```

Replay all **2,500 frozen held-out seeds** (checks SHA-256 hashes first) or sample fresh seeds:

```bash
python eval/holdout.py --replay eval/plan.json --out /tmp/holdout-replay
python eval/holdout.py --out /tmp/holdout-fresh
```

## Evaluator & Physical Constraints

- **Pure rigid-body contact** at `2 ms` (`500 Hz`) timesteps — no welds, grasp constraints, teleportation, or external magnetic forces.
- **Strict failure checks** (`sim/eval.py`): any MuJoCo solver warning, non-finite state, or inter-arm collision fails the trial immediately.
- **Verified grasp & settle**: lifts require positive normal force from both opposing fingers; perturbed blocks discard prior credit; every trial ends with open grippers (`≥ 113 mm` clearance) and `0.35 s` (`175` steps) of settled stability.

## Repository Layout

```text
├── sim/
│   ├── policy.py        # 5,099 B multi-task heuristic controller (all 5 tasks)
│   ├── env.py           # Dual-arm AgileX PiPER MuJoCo workcell builder
│   ├── eval.py          # Contact/warning/settle evaluator
│   └── letters.py       # A–Z 3D stroke collision geometry
├── eval/
│   ├── holdout.py       # SHA-256 verified 2,500-seed holdout runner
│   ├── plan.json        # Frozen held-out seeds & file hashes
│   └── summary.json     # Recorded 2,500/2,500 summary
├── assets/agilex_piper/ # Official MuJoCo Menagerie PiPER MJCF & MIT license
├── requirements.txt
└── LICENSE
```

## Scope & Limitations

- **Simulation only**: results apply to these reconstructed MuJoCo workcells; no physical hardware sim-to-real transfer is claimed.
- **State input**: `sim/policy.py` reads simulated joint states, object poses, targets, and the first local stroke of each letter (workcell builder, evaluator, and stroke table are outside the 5,099 B policy count).
- **Simplified task setups**: both arms are AgileX PiPER (original earbud demo uses Luna V3), and the scored cube sits on a stand with one rotatable right layer (`−90° → 0°`).

## License & Credits

- Code licensed under [MIT](LICENSE).
- AgileX PiPER MJCF adapted from Google DeepMind's [`mujoco_menagerie`](https://github.com/google-deepmind/mujoco_menagerie/tree/main/agilex_piper) ([MIT License](assets/agilex_piper/LICENSE)).
- Inspired by [Jiayi Weng's Heuristic Learning](https://trinkle23897.github.io/beating-neural-nets/) and [INTACT-Zero](https://roboparty.github.io/INTACT-Zero/).
