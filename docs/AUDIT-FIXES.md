# Fixes from the codebase audit of 29 November 2026

What changed in the rules, the network messages and the saves, so that old and new builds are told apart (`SYNC_PROTOCOL` 4 → 5, see `MULTIPLAYER.md`) and old histories are understood.

| Audit | Change | Effect on old histories |
| --- | --- | --- |
| A1.1 | No absolute tick limit on a command or a hash. A peer's history may not jump more than `maxLogJump` (300,000 ticks) between two entries; live commands keep `maxLiveJump`. | Your own saved history past tick 300,000 now loads whole. |
| A1.2 | The defender fights what `det_send` really took out of the field on its copy of the attacker's village. The legacy `attack` op is refused from peers. | Your own old saves with `attack` still load. |
| A1.3 | `accept` carries `y`, the coins the buyer paid; the seller is credited exactly what its copy of the buyer's village shows was paid (`settle` with `y`), at most twice the base price. The trade-pact bonus only counts for a pact with the seller. | A `settle` without `y` (an older build) credits nothing when replayed: villages that sold caravans have less gold after replaying than before. |
