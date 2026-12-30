"""Stress the single-layer policy at 32 translated workstations, with a blind control."""

import json
import math
import sys
import xml.etree.ElementTree as ET
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import mujoco as mj
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from sim import env, eval as benchmark

if (ROOT / "sim/policy_observed.py").exists():
    from sim.policy_observed import Policy
else:
    from sim.policy import Policy


def run(case):
    index, blind = case
    angle = math.tau * index / 32
    shift = np.array([.025 * math.cos(angle), .025 * math.sin(angle), .008 * math.cos(3 * angle)])

    def setup(task, seed, word):
        xml, bases, goals = env.scene(task, seed, word)
        root = ET.fromstring(xml)
        body = root.find('worldbody/body[@name="item0"]')
        support = root.find('worldbody/geom[@name="stand"]')
        # Translate cube, support and scoring target together before compilation.
        for el in (body, support):
            point = np.fromstring(el.get("pos"), sep=" ")
            el.set("pos", env.vec(point + shift))
        model = mj.MjModel.from_xml_string(ET.tostring(root, encoding="unicode"))
        data = mj.MjData(model)
        agent = Policy(task, bases, [(np.array(goals[0]) + shift).tolist()])
        data.qpos[:16].reshape(2, 8)[:, :6] = agent.home
        data.qpos[:16].reshape(2, 8)[:, 6:] = [.035, -.035]
        mj.mj_forward(model, data)
        if blind:
            # The evaluator still reads the real pose. Only the controller sees
            # a constant station origin, even though it has the same goal.
            step = agent.step
            agent.step = lambda q, v, p, R: step(q, v, np.array([[0., 0., .17]]), R)
        return model, data, agent

    old = benchmark.start
    try:
        benchmark.start = setup
        record = benchmark.trial(("rubiks_turn", 871000 + index, "JEPA"))
    finally:
        benchmark.start = old
    return {"input": "fixed" if blind else "measured", "shift_mm": (shift * 1000).tolist(), **record}


if __name__ == "__main__":
    with ProcessPoolExecutor(4) as pool:
        rows = list(pool.map(run, [(i, blind) for i in range(32) for blind in (False, True)]))
    counts = {name: sum(bool(r["passed"]) for r in rows if r["input"] == name)
              for name in ("measured", "fixed")}
    print(counts, "out of 32 each")
    if len(sys.argv) > 1:
        Path(sys.argv[1]).write_text(json.dumps(rows, indent=2) + "\n")
    if counts["measured"] <= counts["fixed"]:
        raise SystemExit("Measured pickup did not outperform the fixed control")
