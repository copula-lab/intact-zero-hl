"""Freeze the simulator and policy before drawing a fresh, reproducible test set."""

import argparse
import hashlib
import json
import random
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import mujoco as mj
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from sim.env import TASKS, DT, PIPER
from sim.eval import HOLD, trial

FILES = ["sim/policy.py", "sim/env.py", "sim/eval.py", "sim/letters.py",
         "eval/holdout.py", str(PIPER.relative_to(ROOT))]


def fingerprints():
    return {f: hashlib.sha256((ROOT / f).read_bytes()).hexdigest() for f in FILES}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="new directory for plan and results")
    parser.add_argument("--replay", type=Path, help="reproduce a saved plan, checking all file hashes")
    parser.add_argument("--jobs", type=int, default=8)
    args = parser.parse_args()
    digest = fingerprints()
    if args.replay:
        plan = json.loads(args.replay.read_text())
        if plan["sha256"] != digest:
            parser.error("Policy, environment or test harness changed since this plan was drawn.")
    else:
        # Keep test seeds separate from all small integer development runs.
        samples = random.SystemRandom().sample(range(2**32, 2**53), 500 * len(TASKS))
        plan = {"sha256": digest, "word": "JEPA",
                "seeds": {task: samples[i*500:(i+1)*500] for i, task in enumerate(TASKS)}}
    args.out.mkdir(parents=True, exist_ok=False)
    (args.out / "plan.json").write_text(json.dumps(plan, indent=2) + "\n")
    output = {"mujoco": mj.__version__, "numpy": np.__version__, "word": plan["word"],
              "timestep": DT, "settle_seconds": round(DT * HOLD, 3),
              "policy_bytes": (ROOT / "sim/policy.py").stat().st_size,
              "policy_sha256": digest["sim/policy.py"], "tasks": {}}
    with ProcessPoolExecutor(args.jobs) as pool:
        for name, seeds in plan["seeds"].items():
            runs = list(pool.map(trial, [(name, seed, plan["word"]) for seed in seeds]))
            good = sum(r["passed"] for r in runs)
            warnings = sum(r.get("reason") == "solver warning" for r in runs)
            output["tasks"][name] = {"passed": good, "trials": len(seeds),
                                     "rate": good / len(seeds), "warnings": warnings}
            (args.out / (name + ".json")).write_text(json.dumps(runs, indent=2) + "\n")
            print(f"{name:17s} {good}/{len(seeds)}  warnings={warnings}", flush=True)
            for run in runs:
                if not run["passed"]:
                    print(run, flush=True)
    if fingerprints() != digest:
        raise RuntimeError("Files changed during the test.")
    (args.out / "summary.json").write_text(json.dumps(output, indent=2) + "\n")
    return int(any(t["rate"] < 0.99 for t in output["tasks"].values()))


if __name__ == "__main__":
    raise SystemExit(main())
