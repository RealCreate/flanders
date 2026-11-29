# Fixes from the codebase audit of 29 November 2026

What changed in the rules, the network messages and the saves, so that old and new builds are told apart (`SYNC_PROTOCOL` 4 → 5, see `MULTIPLAYER.md`) and old histories are understood.

| Audit | Change | Effect on old histories |
| --- | --- | --- |
| A1.1 | No absolute tick limit on a command or a hash. A peer's history may not jump more than `maxLogJump` (300,000 ticks) between two entries; live commands keep `maxLiveJump`. | Your own saved history past tick 300,000 now loads whole. |
| A1.2 | The defender fights what `det_send` really took out of the field on its copy of the attacker's village. The legacy `attack` op is refused from peers. | Your own old saves with `attack` still load. |
| A1.3 | `accept` carries `y`, the coins the buyer paid; the seller is credited exactly what its copy of the buyer's village shows was paid (`settle` with `y`), at most twice the base price. The trade-pact bonus only counts for a pact with the seller. | A `settle` without `y` (an older build) credits nothing when replayed: villages that sold caravans have less gold after replaying than before. |
| A1.4 | `away` is kept per target village too (`away_to`, hashed with the army). `sendatk`/`sendaid` count their soldiers as that village's contingent (`det_send_to`); a `return` names the village (`tag`) and settles only its contingent (`return_army_from`, `return_refused_army_from`). | A `return` without `tag` (an older build) settles everything as before, so old histories replay as they did. |
| Top-10 #5 | Your history is kept in IndexedDB (`flanders-saves`, one record per command, `savestore.ts`); a save appends only what is new. An old save in localStorage (or a restored backup) is moved over on load. `navigator.storage.persist()` is asked for. A failed save says so (a toast, at most once a minute). A pagehide puts the commands not stored yet, and those still being signed, in localStorage (`…:pending`); the next visit adds them (signing the unsigned ones). Backups read the villages out of IndexedDB. Without IndexedDB, saves go to localStorage as before. | Old saves are migrated on first load; nothing is lost. |
| A1.5 | `upgrade` is refused during a battle (-104) and while the building burns (-14), and keeps the building's hit-point fraction across tiers instead of healing it to full. | A history that upgraded mid-battle or a burning building replays with that upgrade refused. |
| A1.6 | Roads have flammability 0. A ruin remembers the building's `aux` (a bridge's span and heading), `mode`, `opts` and worker `target` (`ruin_extra`, beside `ruins`, hashed, snapshot layout G) and a rebuild puts them back (a mine still looks for its deposit again). | Ruins from older snapshots remember nothing, as before. |
| A1.7 | `demolish` is refused during a battle (as `garrison_set` already was). | A history that demolished mid-battle replays with that refused. |
| A1.10 | A robbed caravan's escort comes home (the goods are lost). | |
| A1.7 | At the end of a battle, the archers of a tower or keep that fell and are still standing go back to the barracks. | |
| A1.8 | Training needs healthy adults: at most `adults − sick − 1` recruits (-13 otherwise). | A history that trained from children replays with that refused. |
| A1.9 | Tax is worked out exactly (`tax_payment`: each payment is what the running total gained since the last), with no per-payment rounding and no floor of 1. | Older histories pay different tax when replayed (small villages more at normal and high tax, less at low). |
| A1.10 | Unpaid wages: the deserter is the cheapest soldier (spearmen first), not a ram or catapult. Still one deserter a day, whatever is owed (unchanged: see the balance proposal). | |
| A1.10 | Demolition and cancelled-training refunds fill the stores only up to the storage cap. | |
| A1.10 | `rebuild_cost` adds up `upgrade_cost_for` (the Iron Mine's tools included). | |
| A1.10 | The winter decision's "buy firewood" is refused (-8) when the woodpile is already full. | |
| A3 | Options: House Woodshed and Cellar, Gate Banners and Spikes, Keep Turrets and Beacon each count (they counted once for two). Hospital Chapel ward and Graveyard Chapel of rest give +1 happiness, the Hospital Banner +1% defence like every banner; their texts say so. Wall Stairs is described as what it is (for the look). | Villages with those options get the effect when replayed. |
| 12a | Battles: the trees round a raider's step come from a per-cell memo (`terrain::trees_memo`, derived, not saved or hashed) instead of the noise every time; the nearest-foe search uses a grid (`FoeGrid`) that finds exactly the foe the full scan finds (checked against it in every test battle). | None: state hashes are unchanged. |
