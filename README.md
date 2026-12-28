# LabelQA · 中英游戏界面数字审校

A player sees **20% off** in English and **2折** in Simplified Chinese. Both strings look like discounts. At a base price of 100 the first promises a price of 80, the second a price of 20. This local checker compares the two promises and suggests a Knolo query to explain the discrepancy.

## Try a review

Use Node 24. Run the first two commands without installing packages.

```sh
node --test test.mjs
node audit.mjs examples.json
```

The demo intentionally exits 1 with six mismatches. For your own file pass a UTF-8 JSON array such as `[{"en":"20% off","zh":"8折"}]`. The checker also reads stdin. Each record reports a one-based row and one of three outcomes.

- **MATCH** means equivalent values under the chosen grammar. All rows must match to exit 0.
- **MISMATCH** reports both values in one unit. Fractions stay exact even beyond JavaScript's safe integer range.
- **REVIEW** escalates unknown formats, malformed numbers, partial coins and labels longer than 160 UTF-16 code units.

| English | Flagged translation | Candidate correction | Query |
| --- | --- | --- | --- |
| 20% off | 2折 | 8折 | labelqa discount |
| 1.2M coins | 12万金币 | 120万金币 | labelqa balance |
| +2 pp | 提升2% | 提升2个百分点 | labelqa boost |
| Level 12+ | 超过12级 | 达到12级 | labelqa gate |
| 1500 ms | 1500秒 | 1.5秒 | labelqa timer |
| Buy 2 get 1 free | 买1送2 | 买2送1 | labelqa bundle |

Each row illustrates a supported pair of standalone formats. For instance, an integer level threshold can be expressed inclusively or exclusively. **超过11级** also passes for Level 12+. Review copy in context before shipping. This small grammar does not infer product rules, dynamic rounding, idioms or surrounding prose. The checker only compares the two labels and ignores the teaching fixture's `fix` field.

## Replay all six queries

```sh
npm ci --ignore-scripts --no-audit --no-fund
node pack.mjs
```

After installation all checks run offline. The script creates a fresh local mount under an ignored .build-* directory and starts @knolo/mcp 0.2.4 over stdio. It derives each query from the flagged pair, checks the top hit for the intended repair and replays the matching portable receipt with @knolo/cli 6.2.11. It compares the verified pin and citation with the saved outputs. Only the six synthetic rule queries reach the mount. No personal transcripts or client strings are included.

To check just one pair from the project root, run

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/discount.json --pack evidence/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/discount.json --pack evidence/skills.v5
```

[Full output](evidence/discount.proof.json) · [All six receipts and outputs](evidence/) · [Pin](evidence/pin.json)

```text
sha256    d9e4130d1e4e8c3946ee4508552292468f9cbd707faaaf391da03245c8cc61ed
stateRoot sha256-7dd64d68035503445782ee8131809d659b02dfa9da0aa0a2a3e6db8e59fb243b
verify    ok=true  integrity=record-and-replay  decision=allow
cite      knolo-verified-answer-v1
bundle    sha256-219cb22b8d68579539d15561a3a2f7c91821bebb83ea9962fee41f22d2feeda0
```

The receipt verifies integrity and query replay. Product intent and the quality of a translation still need independent review.

## Build a new edition

Copy the sources to a separate working directory without the evidence folder. Install as above and run `node pack.mjs --build`. It creates isolated skill files from the rules and examples, builds and exports with @knolo/box 0.1.2, queries the image and exports receipts. It refuses to replace an existing evidence folder. Keep newly generated receipts with their own image and refresh the pin in your documentation. To reproduce the published verification use the checked-in bytes.

Based on Knolo's [pack guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [portable receipt workflow](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md).

Original synthetic examples, rule text, pack and source code by Bruce. [Apache-2.0](LICENSE).
