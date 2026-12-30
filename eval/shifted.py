"""Change only the starting XY of each loose item, keeping fixtures and goals fixed."""
import argparse
import hashlib
import json
import math
import random
import sys
import xml.etree.ElementTree as ET
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import mujoco as mj
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from sim import env, eval as benchmark
from sim.policy import Policy


def fingerprints():
    names = ["sim/policy.py", "sim/env.py", "sim/eval.py", "sim/letters.py",
             "eval/shifted.py", str(env.PIPER.relative_to(ROOT))]
    return {f: hashlib.sha256((ROOT / f).read_bytes()).hexdigest() for f in names}


def run(job):
    task, seed, radius = job
    shifts = []

    def setup(task, seed, word):
        xml, bases, goals = env.scene(task, seed, word)
        root = ET.fromstring(xml)
        rng = np.random.default_rng([seed, 0x53484946])
        for body in root.findall("./worldbody/body"):
            if body.find("freejoint") is None:
                continue
            assert body.get("name") == f"item{len(shifts)}"
            angle = rng.uniform(-math.pi, math.pi)
            delta = radius * np.array([np.cos(angle), np.sin(angle)])
            pos = np.fromstring(body.get("pos"), sep=" ")
            pos[:2] += delta / 1000
            shifts.append(delta.tolist())
            body.set("pos", env.vec(pos))
        assert len(shifts) == len(goals)
        # Identical initialization to env.start after changing the input XML.
        model = mj.MjModel.from_xml_string(ET.tostring(root, encoding="unicode"))
        data = mj.MjData(model)
        agent = Policy(task, bases, goals)
        data.qpos[:16].reshape(2, 8)[:, :6] = agent.home
        data.qpos[:16].reshape(2, 8)[:, 6:] = [0.035, -0.035]
        mj.mj_forward(model, data)
        return model, data, agent

    original = benchmark.start
    try:
        benchmark.start = setup
        return {"task": task, "offset_mm": shifts, **benchmark.trial((task, seed, "JEPA"))}
    finally:
        benchmark.start = original


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--jobs", type=int, default=8)
    parser.add_argument("--replay", type=Path)
    parser.add_argument("--trials", type=int, default=500)
    parser.add_argument("--mm", type=float, default=5.0)
    args = parser.parse_args()
    digest = fingerprints()
    if args.replay:
        plan = json.loads(args.replay.read_text())
        if plan["sha256"] != digest:
            parser.error("Policy, evaluator or environment differs from the frozen plan.")
    else:
        seeds = random.SystemRandom().sample(range(2**32, 2**53), args.trials * len(env.TASKS))
        plan = {"sha256": digest, "radius_mm": args.mm,
                "seeds": {t: seeds[i::len(env.TASKS)] for i, t in enumerate(env.TASKS)}}
    args.out.mkdir(parents=True, exist_ok=False)
    (args.out / "plan.json").write_text(json.dumps(plan, indent=2) + "\n")
    radius = plan["radius_mm"]
    jobs = [(t, seed, radius) for t, values in plan["seeds"].items() for seed in values]
    summary = {"mujoco": mj.__version__, "numpy": np.__version__, "radius_mm": radius,
               "policy_bytes": (ROOT / "sim/policy.py").stat().st_size,
               "policy_sha256": digest["sim/policy.py"], "tasks": {}}
    with ProcessPoolExecutor(args.jobs) as pool:
        rows = list(pool.map(run, jobs, chunksize=2))
    for task in env.TASKS:
        trials = [r for r in rows if r["task"] == task]
        passed = sum(r["passed"] for r in trials)
        summary["tasks"][task] = dict(passed=passed, trials=len(trials), rate=passed / len(trials),
            warnings=sum(r.get("reason") == "solver warning" for r in trials))
        (args.out / (task + ".json")).write_text(json.dumps(trials, indent=2) + "\n")
        print(task, passed, "/", len(trials))
        for r in trials:
            if not r["passed"]:
                print(r)
    if fingerprints() != digest:
        raise RuntimeError("Files changed while testing.")
    (args.out / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    return int(any(t["rate"] < .99 for t in summary["tasks"].values()))


if __name__ == "__main__":
    raise SystemExit(main())
