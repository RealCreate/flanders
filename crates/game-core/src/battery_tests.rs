//! The late-game defences: crossbow and gun batteries on watchtowers, and ramparts (a wide wall) that carry crossbow and gun emplacements.
use super::*;
use crate::battle::{CROSSBOW_BATTERY, GUN_BATTERY, RAMPART_TAKES};

fn put(w: &mut World, kind: u8, tier: u8, x: f32, y: f32) -> usize {
    let pad_h = w.base(x, y);
    w.buildings.push(Building { kind, tier, x, y, rot: 0, pad_h, progress: 0, status: 4, aux: -1, staff: 0, residents: 0, hp: battle::max_hp(kind, tier), burning: 0.0, garrison: 0, born: 0, opts: 0, fert: FERT_MAX, mode: 0, target: -1, beff: 100 });
    w.buildings.len() - 1
}

fn rich() -> World { let mut w = World::new(1337, 0, 0); w.stock = [2000; N_RES]; w.population = 60; w }

#[test]
fn a_battery_needs_its_tier_a_good_enough_barracks_and_is_one_per_tower() {
    let mut w = rich();
    let t = put(&mut w, TOWER, 1, 30.0, 30.0) as u32;
    assert_eq!(w.set_option(t, TOWER_CROSSBOW_BIT, true), -10, "a crossbow battery needs a tower of the third tier");
    w.buildings[t as usize].tier = 2;
    assert_eq!(w.set_option(t, TOWER_CROSSBOW_BIT, true), -11, "and a barracks");
    let b = put(&mut w, BARRACKS, 1, -30.0, 30.0);
    assert_eq!(w.set_option(t, TOWER_CROSSBOW_BIT, true), -12, "one that trains knights");
    w.buildings[b].tier = CROSSBOW_BARRACKS;
    let before = w.stock;
    assert_eq!(w.set_option(t, TOWER_CROSSBOW_BIT, true), 0);
    assert!(w.stock[IR as usize] < before[IR as usize] && w.stock[GD as usize] < before[GD as usize], "it is paid for in iron and gold");
    w.buildings[t as usize].tier = 3; w.buildings[b].tier = GUN_BARRACKS;
    assert_eq!(w.set_option(t, TOWER_GUN_BIT, true), -33, "one battery per tower");
    assert_eq!(w.set_option(t, TOWER_CROSSBOW_BIT, false), 0);
    assert_eq!(w.set_option(t, TOWER_GUN_BIT, true), 0, "the gun once the crossbow is off");
    assert_eq!(battery_mounted(TOWER, w.buildings[t as usize].opts), 2);
}

#[test]
fn a_wall_needs_its_rampart_for_an_emplacement_and_loses_it_with_the_rampart() {
    let mut w = rich();
    put(&mut w, BARRACKS, GUN_BARRACKS, -30.0, 30.0);
    let p = put(&mut w, WALL, 3, 30.0, -30.0) as u32;
    assert_eq!(w.set_option(p, WALL_GUN_BIT, true), -34, "a gun needs a rampart to stand on");
    assert_eq!(w.set_option(p, RAMPART_BIT, true), 0);
    assert_eq!(w.set_option(p, WALL_GUN_BIT, true), 0);
    assert_eq!(w.set_option(p, WALL_CROSSBOW_BIT, true), -33, "one emplacement per piece");
    assert_eq!(w.set_option(p, RAMPART_BIT, false), 0);
    assert_eq!(battery_mounted(WALL, w.buildings[p as usize].opts), 0, "pulling the rampart down takes the gun with it");
    let q = put(&mut w, WALL, 1, 40.0, -30.0) as u32;
    assert_eq!(w.set_option(q, RAMPART_BIT, true), -10, "a rampart needs a stone wall");
}

/// A raid on a village with one battery standing towards the raiders: how many raiders are alive after `secs` seconds, and the charcoal left.
fn raid_with(kind: u8, bit: u8, charcoal: i32, secs: f32) -> (u32, i32) {
    let mut w = rich();
    put(&mut w, BARRACKS, GUN_BARRACKS, -30.0, 30.0);
    let (x, y) = (w.buildings[0].x + 22.0, w.buildings[0].y);
    let g = put(&mut w, kind, 3, x, y) as u32;
    if kind == WALL { assert_eq!(w.set_option(g, RAMPART_BIT, true), 0); }
    if bit != u8::MAX { assert_eq!(w.set_option(g, bit, true), 0); }
    w.stock[CH as usize] = charcoal;
    assert!(w.start_raid(0.0, &[10, 0, 2, 0, 0, 0], 0));
    let steps = (secs / 0.25) as u32;   // (a battle step is a quarter second)
    for _ in 0..steps { if w.battle.is_none() { break; } w.battle_substep(); }
    let alive = w.battle.as_ref().map_or(0, |b| b.units.iter().filter(|u| u.side == 1 && u.alive).count() as u32);
    (alive, w.stock[CH as usize])
}

#[test]
fn batteries_shoot_raiders_in_reach_and_a_gun_burns_powder() {
    let secs = 40.0;
    let (none, _) = raid_with(TOWER, u8::MAX, 50, secs);
    let (bolts, _) = raid_with(TOWER, TOWER_CROSSBOW_BIT, 50, secs);
    let (gun, ch) = raid_with(TOWER, TOWER_GUN_BIT, 50, secs);
    eprintln!("raiders left after {secs} s (12 at the start): no battery {none}, crossbow {bolts}, gun {gun}");
    assert!(bolts < none, "a crossbow battery thins the raid ({bolts} left against {none})");
    assert!(gun < none, "so does a gun battery ({gun} against {none})");
    assert!(ch < 50, "every gun shot burns charcoal");
    let (dry, ch) = raid_with(TOWER, TOWER_GUN_BIT, 0, secs);
    assert_eq!(ch, 0); assert!(dry >= gun, "no powder, no shot ({dry} against {gun})");
    let (rampart, _) = raid_with(WALL, WALL_CROSSBOW_BIT, 50, secs);
    assert!(rampart < none, "an emplacement on a rampart shoots too ({rampart} against {none})");
    assert!(CROSSBOW_BATTERY.0 > radii::TOWER_RANGE && GUN_BATTERY.0 > CROSSBOW_BATTERY.0, "they outrange the archers of a tower");
}

#[test]
fn a_rampart_takes_less_from_rams_and_engines() {
    assert!(RAMPART_TAKES < 1.0);
    let mut w = rich();
    let p = put(&mut w, WALL, 2, 30.0, -30.0) as u32;
    assert_eq!(w.blow_taken(&w.buildings[p as usize]), 1.0);
    assert_eq!(w.set_option(p, RAMPART_BIT, true), 0);
    assert_eq!(w.blow_taken(&w.buildings[p as usize]), RAMPART_TAKES, "a rampart takes less of every blow");
    assert!(!World::option_cost_for_flat(WALL, RAMPART_BIT).is_empty());
}
