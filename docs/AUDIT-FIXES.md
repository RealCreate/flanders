# Fixes from the codebase audit of 29 November 2026

What changed in the rules, the network messages and the saves, so that old and new builds are told apart (`SYNC_PROTOCOL` 4 → 5, see `MULTIPLAYER.md`) and old histories are understood.

| Audit | Change | Effect on old histories |
| --- | --- | --- |
| A1.1 | No absolute tick limit on a command or a hash. A peer's history may not jump more than `maxLogJump` (300,000 ticks) between two entries; live commands keep `maxLiveJump`. | Your own saved history past tick 300,000 now loads whole. |
| A1.2 | The defender fights what `det_send` really took out of the field on its copy of the attacker's village. The legacy `attack` op is refused from peers. | Your own old saves with `attack` still load. |
| A1.3 | `accept` carries `y`, the coins the buyer paid; the seller is credited exactly what its copy of the buyer's village shows was paid (`settle` with `y`), at most twice the base price. The trade-pact bonus only counts for a pact with the seller. | A `settle` without `y` (an older build) credits nothing when replayed: villages that sold caravans have less gold after replaying than before. |
| A1.4 | `away` is kept per target village too (`away_to`, hashed with the army). `sendatk`/`sendaid` count their soldiers as that village's contingent (`det_send_to`); a `return` names the village (`tag`) and settles only its contingent (`return_army_from`, `return_refused_army_from`). | A `return` without `tag` (an older build) settles everything as before, so old histories replay as they did. |
| Top-10 #5 | Your history is kept in IndexedDB (`flanders-saves`, one record per command, `savestore.ts`); a save appends only what is new. An old save in localStorage (or a restored backup) is moved over on load. `navigator.storage.persist()` is asked for. A failed save says so (a toast, at most once a minute). A pagehide puts the commands not stored yet, and those still being signed, in localStorage (`…:pending`); the next visit adds them (signing the unsigned ones). Backups read the villages out of IndexedDB. Without IndexedDB, saves go to localStorage as before. | Old saves are migrated on first load; nothing is lost. |
