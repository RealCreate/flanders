//! The smaller rule bugs of the audit of 29 November 2026 (A1.7-A1.10, A3): one test each, named after the finding.
use super::*;
use crate::combat_tests::put_t;

fn rich() -> World { let mut w = World::new(1337, 0, 0); w.stock = [30000; N_RES]; w.cheat(3, 0, 0); w.stock = [30000; N_RES]; w }

/// A1.10: a robbed caravan's escort vanished with the goods.
#[test]
fn a1_10_a_robbed_caravans_escort_comes_home() {
    let mut w = rich(); w.army[0] = 40;
    let (mut sent, mut robbed) = (0, 0);
    for _ in 0..40_000 {
        if sent < 40 && w.caravan_send(IR, 10, 7, 2000.0, 1) == 0 { sent += 1; }
        w.step(); w.raid_warning_ticks = 0; w.battle = None; w.stock[GR as usize] = 300; w.stock[IR as usize] = 300;   // (no raids: they would take soldiers too)
        for e in w.take_events().chunks(4) { if e[0] == EV_ROBBED { robbed += 1; } }
        if sent == 40 && w.caravans.is_empty() { break; }
    }
    assert_eq!(sent, 40); assert!(w.caravans.is_empty());
    assert!(robbed > 0, "some were robbed");
    assert_eq!(w.army[0], 40, "every escort came home, robbed or not ({robbed} robbed)");
}

/// A1.7: demolishing a tower in the middle of a raid sent its archers back to the barracks while they were still shooting on the field (6 -> 10 archers, 3 still fighting).
#[test]
fn a1_7_no_demolishing_during_a_battle() {
    let mut w = rich(); w.army[1] = 6;
    put_t(&mut w, TOWER, 1, 20.0, 0.0); let t = (w.buildings.len() - 1) as u32;
    assert_eq!(w.garrison_set(t, 4), 0); assert_eq!(w.army[1], 2);
    assert!(w.cheat(4, 0, 500), "a raid begins");
    let n = w.buildings.len();
    assert!(!w.demolish(t), "refused while the battle is on");
    assert_eq!(w.buildings.len(), n); assert_eq!(w.army[1], 2, "no archers out of thin air");
}

/// A1.7 related: the archers of a tower that was destroyed in a battle vanished when it ended, even those still standing.
#[test]
fn a1_7_survivors_of_a_destroyed_tower_go_back_to_the_barracks() {
    let mut w = rich(); w.army[1] = 4;
    put_t(&mut w, TOWER, 1, 20.0, 0.0); let t = w.buildings.len() - 1;
    assert_eq!(w.garrison_set(t as u32, 4), 0); assert_eq!(w.army[1], 0);
    assert!(w.cheat(4, 0, 500));
    w.buildings[t].hp = 0.0; w.collect_destroyed();
    assert!(!w.buildings.iter().any(|b| b.kind == TOWER), "the tower is gone");
    let b = w.battle.as_mut().unwrap();
    let archers = b.units.iter().filter(|u| u.side == 0 && u.kind == 1 && !u.from_army && u.alive).count();
    assert_eq!(archers, 4, "its archers still fight");
    for u in b.units.iter_mut().filter(|u| u.side == 1) { u.alive = false; }
    for _ in 0..50 { w.step(); if w.battle.is_none() { break; } }
    assert!(w.battle.is_none(), "the raid is over");
    assert_eq!(w.army[1], 4, "the four survivors are back in the barracks");
}

/// A1.8: training took children: a fresh village of 3 children and 7 adults could train 7 spearmen, leaving no adults at all.
#[test]
fn a1_8_soldiers_are_trained_from_the_adults_only() {
    let mut w = rich(); put_t(&mut w, BARRACKS, 0, 20.0, 10.0);
    w.population = 10; w.children = 3; w.elders = 0; w.sick = 0;
    assert_eq!(w.train(0, 7), -13, "seven would leave no adult");
    assert_eq!(w.train(0, 6), 0, "six leave one");
    assert!(w.adults() >= 1);
    let mut w = rich(); put_t(&mut w, BARRACKS, 0, 20.0, 10.0);
    w.population = 10; w.children = 3; w.elders = 0; w.sick = 2;
    assert_eq!(w.train(0, 5), -13, "the sick are not recruits"); assert_eq!(w.train(0, 4), 0);
}

/// A1.9: below 20 people low, normal and high taxes all gave 24 gold a day (exact: 18, 36, 54) and happiness made no difference.
#[test]
fn a1_9_taxes_are_not_rounded_away() {
    let day = |pop: i64, hap: i64, pct: i64| (0..DAY / 10).map(|k| World::tax_payment(pop * (50 + hap) * pct, k)).sum::<i32>();
    assert_eq!((day(15, 50, 50), day(15, 50, 100), day(15, 50, 150)), (18, 36, 54));
    assert!(day(15, 90, 100) > day(15, 30, 100), "a happier village pays more");
    // the same over any stretch of days: nothing is lost to rounding
    let year: i32 = (0..40 * DAY / 10).map(|k| World::tax_payment(7 * 80 * 100, k)).sum();
    assert_eq!(year, (7 * 80 * 100 * 40 * DAY as i64 / 10 / 100_000) as i32);
}

/// A1.10: when the wages could not be paid, the first to desert were the rams and catapults.
#[test]
fn a1_10_the_cheapest_soldier_deserts_first() {
    let mut w = rich(); w.army = [6, 0, 0, 0, 2, 2];
    w.stock[GD as usize] = 0;
    w.tick = DAY * 30 - 1; w.step();
    assert_eq!((w.army[0], w.army[4], w.army[5]), (5, 2, 2), "a spearman left, the engines stayed");
}

/// A1.10: the demolition refund and a cancelled recruit's refund went over the storage cap.
#[test]
fn a1_10_refunds_stay_within_the_stores() {
    let mut w = rich(); let cap = w.storage_cap();
    put_t(&mut w, HOUSE, 0, 14.0, 4.0); let i = (w.buildings.len() - 1) as u32;
    w.stock = [cap; N_RES];
    assert!(w.demolish(i)); assert!(w.stock.iter().all(|&s| s <= cap), "demolition");
    let mut w = rich(); put_t(&mut w, BARRACKS, 0, 20.0, 10.0); w.population = 40;
    assert_eq!(w.train(0, 3), 0); let cap = w.storage_cap(); w.stock = [cap; N_RES];
    assert_eq!(w.train_cancel(0, 3), 0); assert!(w.stock.iter().all(|&s| s <= cap), "cancelled training");
}

/// A1.10: rebuilding an Iron Mine skipped the tools its upgrades cost.
#[test]
fn a1_10_rebuilding_an_iron_mine_costs_its_tools_too() {
    let k = DEFS.iter().position(|d| d.name == "Iron Mine").unwrap() as u8;
    let c = World::rebuild_cost(k, 2);
    assert!(c.iter().any(|&(r, n)| r == TL && n > 0), "{c:?}");
}

/// A1.10: buying winter firewood with the stores already full charged 60 gold for nothing.
#[test]
fn a1_10_no_firewood_bought_into_full_stores() {
    let mut w = rich(); let cap = w.storage_cap();
    w.choice = Some((CH_WINTER, w.tick)); w.stock[W as usize] = cap; let gold = w.stock[GD as usize];
    assert!(w.choose(0) < 0, "refused"); assert_eq!(w.stock[GD as usize], gold, "nothing paid");
    assert!(w.choice.is_some(), "the decision is still open");
}

/// A3: options that pay for two but counted once, and options whose text promised something they did not do.
#[test]
fn a3_every_option_does_what_it_says_and_they_stack() {
    let perks = |kind: u8, tier: u8, opts: u16| { let mut w = rich(); put_t(&mut w, kind, tier, 30.0, 0.0); w.buildings.last_mut().unwrap().opts = opts; w.perks() };
    assert_eq!(perks(HOUSE, 3, 1 << 2 | 1 << 7).woodsheds, 2, "woodshed and cellar");
    assert_eq!(perks(GATE, 3, 1 << 0 | 1 << 2).banner_pct, 2, "banners and spikes");
    assert_eq!(perks(KEEP, 3, 1 << 2 | 1 << 3).militia, 4, "turrets and beacon");
    assert_eq!(perks(HOSPITAL, 3, 1 << 3).banner_pct, 1, "the hospital's banner, like every banner");
    assert!(perks(HOSPITAL, 3, 1 << 2).happy > perks(HOSPITAL, 3, 0).happy, "the chapel ward lifts spirits");
    assert!(perks(GRAVEYARD, 3, 1 << 0).happy > perks(GRAVEYARD, 3, 0).happy, "the chapel of rest brings comfort");
    let wall = options(WALL); assert!(!wall[0].1.contains("so guards can"), "the stairs promise nothing they do not do: {}", wall[0].1);
}

/// Audit A4: meat is not food, but the Hunter's Lodge said it fed the village and the Smokehouse that smoked meat fed more people.
#[test]
fn a4_no_building_says_meat_feeds_anybody() {
    for d in DEFS.iter().filter(|d| d.outputs.iter().any(|&(r, _)| r == ME) || d.name == "Smokehouse") {
        assert!(!d.desc.contains("feeds the village") && !d.desc.contains("Smoked food feeds"), "{}: {}", d.name, d.desc);
        assert!(d.desc.contains("not a meal") || d.desc.contains("feeds nobody"), "{} should say meat is no meal: {}", d.name, d.desc);
    }
    assert!(!FOODS.iter().any(|&(r, _)| r == ME || r == SM), "the rule itself is unchanged: meat is not food");
}

/// Audit 12b: a crater, a fire's scorch or a ruin changes the ground only round it: the core says where, so the client refreshes that box and not the whole village.
#[test]
fn b12_local_ground_changes_come_with_their_box() {
    let mut w = rich();
    let v0 = w.terrain_version(); assert!(w.take_terrain_box().is_empty());
    w.crater(40.0, 10.0, 2.4, 1.0);
    let b = w.take_terrain_box(); assert_eq!(b.len(), 5);
    assert_eq!(w.terrain_version() - v0, b[4] as u32, "the version moved by exactly the boxed changes");
    assert!(b[0] <= 40.0 - 3.6 && b[2] >= 40.0 + 3.6 && b[1] <= 10.0 - 3.6 && b[3] >= 10.0 + 3.6 && b[2] - b[0] < 10.0, "{b:?}");
    // a ruin: the box covers the building's ground
    put_t(&mut w, HOUSE, 0, -30.0, 12.0); let i = w.buildings.len() - 1; w.buildings[i].hp = 0.0;
    let v1 = w.terrain_version(); w.collect_destroyed();
    let b = w.take_terrain_box(); assert_eq!(w.terrain_version() - v1, b[4] as u32); assert!(b[0] < -30.0 && b[2] > -30.0);
    // anything else that moves the version is not boxed: the client refreshes everything
    let v2 = w.terrain_version(); assert!(w.place(HOUSE, 14, 30, 0) >= 0);
    let b = w.take_terrain_box(); assert!(b.is_empty() || w.terrain_version() - v2 != b[4] as u32);
}
