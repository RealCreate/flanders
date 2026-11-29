//! Battle simulation cost (audit 12a): `cargo test --release -p game-core --lib bench_battle -- --ignored --nocapture`.
//! Prints, for armies of a few sizes, the units on the field, the milliseconds per tick and the state hash after the fight has gone on a while
//! (the hash must not change when the simulation is made faster).
use super::*;

fn village(def: u32) -> World {
    let mut w = World::new(1337, 0, 0); w.stock = [30000; N_RES]; w.cheat(3, 0, 0); w.stock = [30000; N_RES]; w.population = 200;
    for (x, y) in [(14, 4), (20, 8), (-14, 6), (-20, 12), (6, 26), (-6, 26), (26, -10), (-26, -10)] { w.place(HOUSE, x, y, 0); }
    w.army = [def, def / 2, def / 2, def / 4, 0, 0];
    w
}

#[test]
#[ignore]
fn bench_battle() {
    battle::CHECK_GRID.store(std::env::var("BENCH_CHECK").is_ok(), std::sync::atomic::Ordering::Relaxed);   // (timed without the test-only cross-check)
    let only: Option<usize> = std::env::var("BENCH_ONLY").ok().and_then(|v| v.parse().ok());
    for (k, (def, atk)) in [(40u32, [60u32, 40, 40, 20, 4, 2]), (60, [100, 60, 60, 30, 6, 4]), (100, [170, 100, 100, 60, 10, 6]), (160, [300, 170, 170, 110, 16, 10])].into_iter().enumerate() {
        if only.is_some_and(|o| o != k) { continue; }
        let mut w = village(def);
        assert!(w.start_raid_equipped(0.7, &atk, 7, 0));
        for _ in 0..30 { w.step(); }   // past the deployment, into the fight
        let units = w.battle.as_ref().map_or(0, |b| b.units.iter().filter(|u| u.alive).count());
        let t = std::time::Instant::now(); let mut ticks = 0;
        for _ in 0..40 { if w.battle.is_none() { break; } w.step(); ticks += 1; }
        let ms = t.elapsed().as_secs_f64() * 1000.0 / ticks.max(1) as f64;
        let rest = std::env::var("BENCH_REST").ok().and_then(|v| v.parse().ok()).unwrap_or(200);
        for _ in 0..rest { w.step(); }
        println!("BENCH units {units} ticks {ticks} ms/tick {ms:.1} hash {}", w.state_hash());
    }
}
