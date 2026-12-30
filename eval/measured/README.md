# Measured pickup, before centering

The 5,071-byte policy and results come from [da248cc](https://github.com/copula-lab/intact-zero-hl/tree/da248cc97cac4bc1166cc700bb37dad759b047fa). The standard tests include one earbud miss. The 32 supported cube tests moved the stand and object together. This controller followed the shifted pickup but often missed the final target when only the cube moved. See [the fixed-stand comparison](../fixed_stand.json).

To replay the old plan, use the code from that commit.

```sh
git worktree add --detach ../intact-measured da248cc97cac4bc1166cc700bb37dad759b047fa
cd ../intact-measured
python eval/holdout.py --replay eval/plan.json --out /tmp/intact-measured-results
```
