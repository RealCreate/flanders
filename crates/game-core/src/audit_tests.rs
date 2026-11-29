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
