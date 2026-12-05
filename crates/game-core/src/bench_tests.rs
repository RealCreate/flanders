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

/// The cost of a wall ring manned by crossbowmen: the biggest raid of `bench_battle`, with and without a ring of 40 rampart pieces carrying five each (200 crossbowmen).
/// `cargo test --release -p game-core --lib bench_battle_walls -- --ignored --nocapture`
#[test]
#[ignore]
fn bench_battle_walls() {
    battle::CHECK_GRID.store(std::env::var("BENCH_CHECK").is_ok(), std::sync::atomic::Ordering::Relaxed);   // (timed without the test-only cross-check)
    for manned in [false, true] {
        let mut w = village(160);
        let (hx, hy) = (w.buildings[0].x, w.buildings[0].y);
        for k in 0..40 {
            let a = k as f32 / 40.0 * std::f32::consts::TAU;
            let (x, y) = (hx + a.cos() * 38.0, hy + a.sin() * 38.0);
            let pad_h = w.base(x, y);
            w.buildings.push(Building { kind: WALL, tier: 3, x, y, rot: 0, pad_h, progress: 0, status: 4, aux: -1, staff: 0, residents: 0, hp: battle::max_hp(WALL, 3), burning: 0.0, garrison: 0, born: 0, opts: 1 << RAMPART_BIT, fert: FERT_MAX, mode: 0, target: -1, beff: 100 });
            if manned { w.army[1] += 5; let i = w.buildings.len() as u32 - 1; assert_eq!(w.garrison_set(i, 5), 0); }
        }
        assert!(w.start_raid_equipped(0.7, &[300, 170, 170, 110, 16, 10], 7, 0));
        for _ in 0..30 { w.step(); }
        let units = w.battle.as_ref().map_or(0, |b| b.units.iter().filter(|u| u.alive).count());
        let t = std::time::Instant::now(); let mut ticks = 0;
        for _ in 0..40 { if w.battle.is_none() { break; } w.step(); ticks += 1; }
        let ms = t.elapsed().as_secs_f64() * 1000.0 / ticks.max(1) as f64;
        println!("BENCH walls manned {manned} units {units} ticks {ticks} ms/tick {ms:.2} hash {}", w.state_hash());
    }
}
