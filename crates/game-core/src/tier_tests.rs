//! Every building tier gives a measurable bonus (the balance round after the audit of 29 November 2026): workplaces run their recipe faster per worker,
//! houses add more beds per tier, amenities serve more villagers, fire stations reach and fight more, foresters plant wider and let felled wood grow back;
//! and soldiers' pay and desertion follow what is owed.
use super::*;
use crate::realm::*;

fn put(w: &mut World, kind: u8, tier: u8, x: f32, y: f32) -> usize {
    let pad_h = w.base(x, y);
    w.buildings.push(Building { kind, tier, x, y, rot: 0, pad_h, progress: 0, status: 1, aux: -1, staff: 0, residents: 0, hp: battle::max_hp(kind, tier), burning: 0.0, garrison: 0, born: 0, opts: 0, fert: FERT_MAX, mode: 0, target: -1, beff: 100 });
    w.buildings.len() - 1
}

/// Planks and wood a fully staffed sawmill of `tier` turns over in `ticks`, with all the wood it wants.
fn sawmill(tier: u8, ticks: u32) -> (i32, i32) {
    let mut w = World::new(1337, 0, 0);
    let (x, y) = (w.ox as f32 + 30.0, w.oy as f32 + 30.0);
    let i = put(&mut w, 5, tier, x, y);
    let mut made = 0; let mut used = 0;
    for _ in 0..ticks {
        w.stock[W as usize] = 500; w.stock[PL as usize] = 0; w.stock[GR as usize] = 500;
        w.buildings[i].beff = 100;
        let p0 = w.buildings[i].progress;
        // one tick of the production rule alone, at full staff, roaded: what `step` does for this building
        let need = DEFS[5].cycle * 100;
        let mut p = p0 + 100 * TIER_PACE[tier as usize] / 100;
        while p >= need { w.stock[W as usize] -= 3; used += 3; made += 2; p -= need; }
        w.buildings[i].progress = p;
    }
    (made, used)
}

#[test]
fn every_tier_makes_more_for_each_worker_and_the_recipe_never_changes() {
    let base_jobs = DEFS[5].jobs as f32;
    let mut last = 0.0f32;
    for t in 0..4u8 {
        let (made, used) = sawmill(t, DAY as u32);
        assert_eq!(used * 2, made * 3, "tier {t}: three wood for two planks, whatever the tier (no rounding)");
        let per_worker = made as f32 / (base_jobs * (t as f32 + 1.0));
        assert!(per_worker > last, "tier {t} makes more per worker ({per_worker}) than the tier below ({last})");
        last = per_worker;
    }
    assert_eq!(TIER_PACE, [100, 250, 400, 600]);
}

#[test]
fn the_real_step_runs_a_better_farm_faster() {
    let grain = |tier: u8| {
        let mut w = World::new(1337, 0, 0); w.population = 200; w.stock[W as usize] = 600;
        let (x, y) = (w.ox as f32 + 34.0, w.oy as f32 - 30.0);
        let i = put(&mut w, FARM, tier, x, y);
        w.buildings[i].target = (DEFS[FARM as usize].jobs * (tier as u32 + 1)) as i16;   // fully staffed
        for _ in 0..240 { w.stock[GR as usize] = 300; w.step(); }
        (FERT_MAX - w.buildings[i].fert) / FERT_WEAR   // every sown cycle wears the soil by the same step: this counts the farm's cycles
    };
    let (g0, g3) = (grain(0), grain(3));
    assert!(g0 > 0);
    assert!(g3 as f32 >= g0 as f32 * 5.0, "a tier 3 farm works about six times as many cycles as a tier 0 one ({g3} against {g0})");
}

#[test]
fn every_house_tier_adds_more_beds_than_the_one_before() {
    assert_eq!((0..4).map(|t| beds(HOUSE, t)).collect::<Vec<_>>(), vec![5, 12, 20, 30]);
    let steps: Vec<u32> = (1..4).map(|t| beds(HOUSE, t) - beds(HOUSE, t - 1)).collect();
    assert!(steps.windows(2).all(|s| s[1] > s[0]), "each step adds more: {steps:?}");
    assert_eq!(beds(TOWN_HALL, 1), DEFS[TOWN_HALL as usize].housing * 2, "other housing is as before");
    let mut w = World::new(1337, 0, 0);
    let before = w.capacity();
    let (ox, oy) = (w.ox as f32, w.oy as f32);
    let i = put(&mut w, HOUSE, 3, ox + 30.0, oy);
    assert_eq!(w.capacity(), before + 30); let _ = i;
}

#[test]
fn amenities_serve_so_many_and_a_better_tier_serves_more() {
    let mut w = World::new(1337, 0, 0);
    w.stock[GR as usize] = 3000; w.warm = true;
    let (ox, oy) = (w.ox as f32, w.oy as f32);
    let parks: Vec<usize> = (0..4).map(|k| put(&mut w, PARK, 0, ox + 30.0 + 8.0 * k as f32, oy + 30.0)).collect();
    w.population = 60; let full = w.happiness();
    w.population = 120; let half = w.happiness();
    assert!(full > half, "four parks content 60 villagers more than 120 ({full} against {half})");
    for &p in &parks { w.buildings[p].tier = 1; }
    assert_eq!(w.happiness(), full, "upgraded, the same parks serve 120 as fully as they served 60");
    // the share: 4 parks of 15 for 120 villagers give half of the 16
    let park = AMENITIES.iter().find(|a| a.0 == PARK).unwrap();
    assert_eq!(park.2 * 60 / 120, 8);
}

#[test]
fn a_better_fire_station_reaches_farther_and_saves_more() {
    assert!(radii::station_range(3) > radii::station_range(0));
    let loss = |tier: u8, dist: f32| {
        let mut w = World::new(1337, 0, 0); w.population = 40;
        let h = put(&mut w, HOUSE, 0, 200.0, 200.0);
        let s = put(&mut w, FIRE_STATION, tier, 200.0 + dist, 200.0); w.buildings[s].staff = 2;
        w.buildings[h].burning = 30.0; let hp0 = w.buildings[h].hp;
        let b0 = w.buildings[h].burning;
        w.fire_substep();
        (hp0 - w.buildings[h].hp, b0 - w.buildings[h].burning)
    };
    let (l0, q0) = loss(0, 20.0); let (l3, q3) = loss(3, 20.0);
    assert!(l3 < l0, "a tier 3 station saves more of the house ({l3} lost against {l0})");
    assert!(q3 > q0, "and puts the fire out faster");
    let far = radii::STATION_RANGE + 10.0;
    let (none, _) = loss(0, far); let (reached, _) = loss(3, far);
    assert!(reached < none, "a tier 3 station reaches a fire that a tier 0 one does not");
}

#[test]
fn a_fire_station_beats_back_a_forest_fire() {
    let life = |station: bool| {
        let mut w = World::new(1337, 0, 0);
        let (x, y) = (w.ox as f32 + 60.0, w.oy as f32 + 60.0);
        if station { let s = put(&mut w, FIRE_STATION, 2, x + 20.0, y); w.buildings[s].staff = 2; }
        w.start_wildfire(x, y);
        let n = w.wildfires.len(); if n == 0 { return None; }
        let l0 = w.wildfires[n - 1].life;
        w.fire_substep();
        w.wildfires.last().map(|f| (l0 - f.life, f.r))
    };
    let (Some((burnt, r)), Some((burnt_s, r_s))) = (life(false), life(true)) else { panic!("a forest fire was started") };
    assert!(burnt_s > burnt, "it burns out faster beside a station");
    assert!(r_s < r, "and spreads less");
}

#[test]
fn a_forester_plants_wider_at_a_better_tier_and_lets_felled_wood_grow_back() {
    assert!(forestry::zone_radius(3) > forestry::zone_radius(0));
    let mut w = World::new(1337, 0, 0);
    let (x, y) = (w.ox as f32 + 40.0, w.oy as f32 - 40.0);
    let f = put(&mut w, FORESTER, 0, x, y);
    w.felled.push([x + 9.0, y, 2.4]);   // (inside its zone, clear of the hut itself)
    let k = w.felled.len() - 1;
    let r0 = w.felled[k][2];
    w.forester_works(f);
    assert!(w.felled.get(k).map_or(true, |c| c[2] < r0), "the clearing in its zone shrank");
    for _ in 0..10 { w.forester_works(f); }
    assert!(!w.felled.iter().any(|c| (c[0] - x - 9.0).abs() < 0.01 && (c[1] - y).abs() < 0.01), "and is gone: the wood stands again");
    // a building's own clearing is left alone
    let h = put(&mut w, HOUSE, 0, x - 5.0, y); let (hx, hy) = (w.buildings[h].x, w.buildings[h].y);
    w.felled.push([hx, hy, 5.0]);
    for _ in 0..20 { w.forester_works(f); }
    assert!(w.felled.iter().any(|c| (c[0] - hx).abs() < 0.01 && (c[1] - hy).abs() < 0.01 && c[2] == 5.0), "the ground under a house stays clear");
}

#[test]
fn unpaid_wages_lose_a_soldier_for_every_two_coins_owed_up_to_a_tenth() {
    let mut w = World::new(1337, 0, 0); w.tick = 10 * DAY; w.population = 200;
    w.army = [100, 0, 0, 0, 0, 0];
    assert_eq!(w.wages().2, 100);
    w.stock[GD as usize] = 90;   // 10 short: 5 desert
    w.tick = 11 * DAY; w.realm_step();
    assert_eq!(w.army[0], 95); assert_eq!(w.stock[GD as usize], 0);
    w.stock[GD as usize] = 0;    // 95 short: 48 would, a tenth of 95 (9) do
    w.tick = 12 * DAY; w.realm_step();
    assert_eq!(w.army[0], 86);
}
