"""Matched 5 mm development cases, including the starts used to choose centering."""
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
import sys

import shifted

EVAL = Path(__file__).resolve().parent

def policy(name):
    spec = spec_from_file_location(name, EVAL / name / "policy.py")
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.Policy

versions = {"v1": policy("baseline"), "v2": policy("measured"), "v3": shifted.Policy}

def run(seed):
    results = {}
    for name, agent in versions.items():
        shifted.Policy = agent
        row = shifted.run(("rubiks_turn", seed, 5.0))
        results[name] = "pass" if row["passed"] else row["reason"]
    return {"seed": seed, "xy_mm": row["offset_mm"][0], **results}

if __name__ == "__main__":
    with ProcessPoolExecutor(3) as pool:
        rows = list(pool.map(run, json.loads((EVAL / "fixed_seeds.json").read_text())))
    for name in versions:
        print(name, Counter(r[name] for r in rows))
    Path(sys.argv[1]).write_text(json.dumps(rows, indent=2) + "\n")
