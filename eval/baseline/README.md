# Original single-turn evaluation

The unchanged 5,099-byte policy, frozen plan and summary come from [6163712](https://github.com/copula-lab/intact-zero-hl/tree/6163712ea9c57bcf71b48c3b0063f58a51e15a58). The supported cube grasp used fixed world coordinates. Run the original evaluator with that exact source tree to reproduce the original report.

```sh
git worktree add --detach ../intact-original 6163712ea9c57bcf71b48c3b0063f58a51e15a58
cd ../intact-original
python eval/holdout.py --replay eval/plan.json --out /tmp/intact-original-results
```

Use a new output directory each time. The main branch uses a fresh plan for the revised policy. The two reports cover different seeds.
