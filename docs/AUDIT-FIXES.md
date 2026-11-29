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
| 12b | The core keeps the box of ground changed by craters, scorch and ruins (`take_terrain_box`, derived, not hashed; the terrain version moves exactly as before). When the version moved only by those, the client re-levels that box alone, and with no building added or lost it skips the full building sync. | None. |
| 12c | A Software preset, chosen by itself when gpucheck finds a software renderer: trees to 200 m, only half of each tile's trees beyond 120 m, the plain far trees from 70 m and the coarse ground buffers from a third of the usual distance. | None (display only). |
| 12d | Per-tick work: syncField reuses the buildings afterTick already read and reads the bridges once; the builders' job objects are refilled, not rebuilt; the minimap's entry for a village is rebuilt only when its buildings changed, and the explored map is read once a tick. | None. |

## Leftovers (branch `audit-leftovers`)

None of these change the rules, the state hash or the network messages, so `SYNC_PROTOCOL` stays 5.

| Audit | Change | Effect on old histories |
| --- | --- | --- |
| A1.10 | `world_restore` refuses a snapshot whose fields the rules would use as an impossible index or place: a building kind outside the catalogue or a tier past its kind's last, non-finite positions or hit points, a deposit kind's `aux` past the deposit list, a ruin of no whole kind, a fog map of the wrong size, more wild places visited than the map has, a battle unit of no kind or a boss past the list. A shorter list of wild places visited is filled up with "not yet". | A refused checkpoint falls back to replaying the history, as before. |
| A1.1 (follow-up) | Your own history has no count limit either: `validSavedLog` reads all of it, a backup's saved village and a restart's archive are not refused past 60,000 commands, and the backup's 24 MB total no longer counts saved villages. Peers keep `maxLogEntries` and the cap on a rival's log. | Saves past 60,000 commands load whole. |
| A1.10 | The village clock keeps real time down to 2 frames a second (a frame moves it by up to 0.5 s), runs at most 2 ticks a frame and owes at most 2 (`clock.ts`). | None (peers stay in step through command ticks). |
