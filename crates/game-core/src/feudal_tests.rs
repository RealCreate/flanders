//! Opinion with reasons, honour and defiance (feudal.rs, docs/FEUDAL-PLAN.md phase 1).
use super::*;
use crate::feudal::*;

fn world() -> World { let mut w = World::new(1337, 0, 0); w.stock = [300; N_RES]; w }
/// Move to the start of day `d` and run the daily turn of the opinions.
fn day(w: &mut World, d: u64) { w.tick = d * DAY; w.opinion_day(); }
/// Step the world until every errand on the road has arrived.
fn until_arrived(w: &mut World) { for _ in 0..4000 { if w.journeys.is_empty() { return; } w.step(); w.stock[GR as usize] = 300; } panic!("the errand never arrived"); }
fn reasons(w: &World, tag: i32) -> Vec<(i32, i32)> { w.opinion_flat(tag).chunks(3).map(|c| (c[0], c[1])).collect() }

#[test]
fn the_relation_is_the_sum_of_its_reasons_clamped() {
    let mut w = world();
    w.opinion_add(7, OP_GIFT, 8); w.opinion_add(7, OP_TRADE, 2); w.rel_add(7, 5);
    assert_eq!(w.relation(7), 15);
    assert_eq!(reasons(&w, 7), vec![(OP_GIFT as i32, 8), (OP_TRADE as i32, 2), (OP_OLD as i32, 5)]);
    w.opinion_add(7, OP_ATTACKED, 0); assert_eq!(w.relation(7), -25, "an attack weighs -40");
    w.opinion_add(7, OP_ATTACKED, 0); assert_eq!(w.relation(7), -25, "a second attack renews the grudge, it does not stack");
    w.rel_add(7, -100); w.opinion_add(7, OP_TREACHERY, 0); assert_eq!(w.relation(7), -100, "clamped at -100");
    let mut u = world(); u.rel_add(3, 90); u.opinion_add(3, OP_GIFT, 30); assert_eq!(u.relation(3), 100, "clamped at 100");
    assert_eq!(u.relation(4), 0, "a stranger is neutral");
    assert_eq!(u.relation_with_honour(3, 0), 100);
    assert_eq!(world().relation_with_honour(9, 100), 10, "honour 100 adds 10");
    assert_eq!(world().relation_with_honour(9, 0), -10, "honour 0 takes 10");
    assert_eq!(honour_opinion(50), 0);
}

#[test]
fn grudges_run_out_and_gifts_fade() {
    let mut w = world();
    w.opinion_add(7, OP_ATTACKED, 0); w.opinion_add(7, OP_GIFT, 8);
    assert_eq!(w.opinion_flat(7)[2], 60, "60 days left");
    day(&mut w, 30); assert_eq!(w.opinion_flat(7)[2], 30);
    day(&mut w, 59); assert!(reasons(&w, 7).iter().any(|r| r.0 == OP_ATTACKED as i32));
    w.tick = 60 * DAY; assert!(!reasons(&w, 7).iter().any(|r| r.0 == OP_ATTACKED as i32), "gone the moment it runs out, before the daily turn");
    day(&mut w, 60); assert!(!w.opinions.iter().any(|o| o.reason == OP_ATTACKED), "and pruned on the daily turn");
    assert!(w.relation(7) < 8 && w.relation(7) >= 0, "the gift faded: {}", w.relation(7));
    for d in 61..100 { day(&mut w, d); }
    assert_eq!(w.relation(7), 0); assert!(w.opinions.is_empty(), "nothing left to remember");
}

#[test]
fn gifts_stack_only_so_far() {
    let mut w = world();
    for _ in 0..10 { w.opinion_add(7, OP_GIFT, 8); }
    assert_eq!(w.relation(7), GIFT_CAP);
    for _ in 0..30 { w.opinion_add(7, OP_TRADE, 2); }
    assert_eq!(w.relation(7), GIFT_CAP + TRADE_CAP);
    // envoys go through the same cap
    let mut e = world(); for d in 0..8 { e.tick = d * 4 * DAY; assert_eq!(e.envoy(7), 0); } assert_eq!(e.relation(7), GIFT_CAP);
}

#[test]
fn a_marriage_adds_and_keeps_its_floor() {
    let mut w = world(); w.rel_add(7, 35);
    assert_eq!(w.marriage(7), 0); assert_eq!(w.relation(7), 35 + MARRIED_BONUS);
    assert!(reasons(&w, 7).contains(&(OP_MARRIED as i32, MARRIED_BONUS)));
    w.rel_add(7, -100); w.opinion_add(7, OP_ATTACKED, 0); assert_eq!(w.relation(7), MARRIED_FLOOR, "a marriage keeps relations from falling below 20");
    w.declare_war(7); assert!(!w.married_to(7)); assert!(w.relation(7) <= -80);
}

#[test]
fn defiance_then_war_costs_no_honour() {
    let mut w = world(); w.rel_add(7, 40); w.treaty_set(7, TREATY_PEACE, 30); w.marriage(7);
    assert_eq!(w.journey_start(JK_DEFY, 7, 0, 100.0), 0);
    assert_eq!(w.journey_start(JK_DEFY, 7, 0, 100.0), -7, "one at a time");
    assert!(w.has_treaty(7, TREATY_PEACE) && w.married_to(7), "nothing happens before the herald arrives");
    until_arrived(&mut w);
    assert!(!w.has_treaty(7, TREATY_PEACE) && !w.married_to(7), "the defiance ends treaties and marriage");
    assert_eq!(w.honour(), HONOUR_START - HONOUR_UNJUST_DEFIANCE, "they did us no wrong: defying them costs 10");
    assert_eq!(w.defied_flat().len(), 2);
    assert!(!w.war_lawful_now(7), "not lawful the moment the defiance arrives");
    let h = w.honour();
    w.tick += DEFY_DAYS * DAY;
    assert!(w.war_lawful_now(7));
    w.declare_war(7);
    assert_eq!(w.honour(), h, "a war after a defiance costs no honour");
    assert_eq!(w.war_lawful(7), 1); assert_eq!(w.war_record_flat()[2], 1);
    assert!(w.relation(7) <= -80);
    // too late: the defiance has lapsed
    let mut late = world(); late.defiance_arrived(5); late.tick += DEFY_LASTS * DAY; let h = late.honour(); late.declare_war(5);
    assert_eq!(late.honour(), h - HONOUR_WAR_WITHOUT_DEFIANCE, "a defiance a month old no longer covers a war");
}

#[test]
fn war_without_defiance_costs_honour_and_the_target_remembers() {
    let mut w = world(); w.take_events();
    assert_eq!(w.journey_start(JK_WAR, 7, 0, 100.0), 0);
    until_arrived(&mut w);
    assert_eq!(w.honour(), HONOUR_START - HONOUR_WAR_WITHOUT_DEFIANCE);
    assert_eq!(w.war_lawful(7), 0); assert_eq!(w.war_lawful(8), -1);
    let ev = w.take_events();
    assert!(ev.chunks(4).any(|e| e[0] == EV_DIPLO && e[1] == 5 && e[2] == HONOUR_WAR_WITHOUT_DEFIANCE), "the event says so: {ev:?}");
    // the target hears of it through its own command
    let mut t = world(); t.rel_add(1, 50); t.treaty_set(1, TREATY_PEACE, 30);
    assert_eq!(t.hear(JK_WAR, 1, false), 0);
    assert!(!t.has_treaty(1, TREATY_PEACE), "the target's treaties end too");
    assert!(reasons(&t, 1).contains(&(OP_TREACHERY as i32, -50)));
    assert!(t.relation(1) <= -100 + 1);
    assert!(t.wronged_by(1), "war on them back is lawful");
    let h = t.honour(); t.declare_war(1); assert_eq!(t.honour(), h, "answering a treacherous war costs nothing");
    // a lawful war is not treachery for the target
    let mut l = world(); l.hear(JK_DEFY, 1, false); l.hear(JK_WAR, 1, true);
    assert!(!reasons(&l, 1).iter().any(|r| r.0 == OP_TREACHERY as i32));
    assert!(reasons(&l, 1).contains(&(OP_DEFIED as i32, -20)));
    // third parties who hear of it
    let mut n = world(); n.hear(HEAR_TREACHERY, 1, false); assert_eq!(n.relation(1), -15);
    assert_eq!(n.hear(42, 1, false), -1); assert_eq!(n.hear(JK_WAR, 0, false), -1);
}

#[test]
fn defying_a_village_that_wronged_us_is_free() {
    let mut w = world();
    w.start_raid(0.5, &[3, 0, 0, 0, 0, 0], 7); w.battle = None;   // they march on us
    assert!(w.wronged_by(7));
    w.defiance_arrived(7);
    assert_eq!(w.honour(), HONOUR_START, "they attacked us first");
    w.declare_war(7); assert_eq!(w.honour(), HONOUR_START, "and war on them is lawful");
}

#[test]
fn honour_comes_back_slowly_and_only_to_fifty() {
    let mut w = world(); w.honour = 20;
    for d in 1..=100 { day(&mut w, d); }
    assert_eq!(w.honour(), 30, "1 point every 10 days");
    w.honour = 49; for d in 101..=300 { day(&mut w, d); } assert_eq!(w.honour(), HONOUR_START, "it stops at 50");
    w.honour = 80; for d in 301..=400 { day(&mut w, d); } assert_eq!(w.honour(), 80, "honour above 50 is kept");
    let mut z = world(); for _ in 0..6 { z.war_begins(9); } assert_eq!(z.honour(), 0, "never below 0");
}

#[test]
fn the_list_is_capped_deterministically() {
    let mut w = world();
    for t in 1..=(MAX_OPINIONS as i32 + 40) { w.rel_add(t, 1 + t % 5); }
    assert_eq!(w.opinions.len(), MAX_OPINIONS);
    w.opinion_add(9999, OP_TREACHERY, 0);
    assert!(w.opinions.iter().any(|o| o.tag == 9999), "a strong grudge makes room for itself");
    assert_eq!(w.opinions.len(), MAX_OPINIONS);
    let mut v = world(); for t in 1..=(MAX_OPINIONS as i32 + 40) { v.rel_add(t, 1 + t % 5); } v.opinion_add(9999, OP_TREACHERY, 0);
    assert_eq!(v.state_hash(), w.state_hash(), "every peer drops the same");
}

#[test]
fn opinions_honour_and_defiances_survive_a_snapshot_and_are_hashed() {
    let mut w = world();
    w.rel_add(7, 12); w.opinion_add(7, OP_GIFT, 16); w.opinion_add(8, OP_ATTACKED, 0); w.married.push(9);
    w.defiance_arrived(8); w.tick += 5 * DAY; w.declare_war(8); w.declare_war(5);
    assert!(w.honour() < HONOUR_START);
    let back = world_restore(&w.snapshot()).expect("restores");
    assert_eq!(back.opinions, w.opinions); assert_eq!(back.honour, w.honour); assert_eq!(back.defied, w.defied); assert_eq!(back.wars, w.wars);
    assert_eq!(back.state_hash(), w.state_hash());
    assert!(back.snapshot() == w.snapshot());
    let mut other = world_restore(&w.snapshot()).unwrap(); other.honour += 1; assert_ne!(other.state_hash(), w.state_hash(), "honour is in the hash");
    let mut other = world_restore(&w.snapshot()).unwrap(); other.opinions[0].value += 1; assert_ne!(other.state_hash(), w.state_hash(), "opinions are in the hash");
    let mut other = world_restore(&w.snapshot()).unwrap(); other.defied.clear(); assert_ne!(other.state_hash(), w.state_hash(), "defiances are in the hash");
    // nonsense is refused
    let spoils: [fn(&mut World); 3] = [|w| w.honour = 101, |w| w.opinions.push(Opinion { tag: 3, reason: 99, value: 5, until: 0 }), |w| w.opinions.push(Opinion { tag: 7, reason: OP_OLD, value: 5, until: 0 })];
    for spoil in spoils {
        let mut bad = world_restore(&w.snapshot()).unwrap(); spoil(&mut bad); assert!(world_restore(&bad.snapshot()).is_none());
    }
}

/// Turn a snapshot of the newest layout into one of layout I: the manor's block (M), the siege's block (L), the Crown's block (K) and the opinions' block (J) are dropped.
fn as_layout_i(bytes: &[u8]) -> Vec<u8> {
    snapshot_at_layout(bytes, b"FLWORLDI")
}

#[test]
fn a_snapshot_from_before_opinions_had_reasons_still_loads() {
    let mut w = world(); w.married.push(9);
    w.old_relations = vec![(7, 33), (8, -50), (9, 40)];
    let back = world_restore(&as_layout_i(&w.snapshot())).expect("an older snapshot restores");
    assert_eq!(back.honour(), HONOUR_START);
    assert_eq!(back.relation(7), 33); assert_eq!(back.relation(8), -50); assert_eq!(back.relation(9), 40, "the marriage's bonus is not counted twice");
    assert_eq!(reasons(&back, 7), vec![(OP_OLD as i32, 33)], "one modifier of old feelings");
    assert!(back.old_relations.is_empty());
    // and it fades as the number did
    let mut b = back; for d in 1..=30 { day(&mut b, d); } assert_eq!(b.relation(7), 23);
}

#[test]
fn defiance_and_hearing_replay_the_same() {
    let run = || {
        let mut w = world(); w.rel_add(4, 20);
        w.journey_start(JK_DEFY, 4, 0, 200.0); w.journey_start(JK_ENVOY, 6, 0, 50.0);
        for t in 0..1500 { w.step(); w.stock[GR as usize] = 300; if t == 900 { w.journey_start(JK_WAR, 4, 0, 50.0); } if t == 1000 { w.hear(JK_WAR, 6, false); } }
        (w.state_hash(), w.honour(), w.relations_flat())
    };
    let a = run(); assert_eq!(a, run());
    assert_eq!(a.1, HONOUR_START - HONOUR_UNJUST_DEFIANCE, "the war came well after the defiance: only the defiance cost honour");
}

#[test]
fn war_brings_even_a_devoted_village_down_to_minus_eighty() {
    let mut w = world(); w.rel_add(7, 70); w.opinion_add(7, OP_GIFT, 30);
    w.declare_war(7); assert_eq!(w.relation(7), -80, "the old -80 - max(r, 0)");
    let mut t = world(); t.rel_add(1, 90); t.hear(JK_WAR, 1, true); assert_eq!(t.relation(1), -80);
    assert!(world_restore(&w.snapshot()).is_some(), "a war of -170 is a valid modifier");
}

fn deliver_feudal(from: &mut World, from_tag: i32, to: &mut World, to_tag: i32) {
    from.tick += DAY;
    to.tick += DAY;
    let dispatches = from.homage_letters(to_tag, to.homage_seen(from_tag));
    for l in dispatches.chunks_exact(3) {
        assert!(to.homage_receive(from_tag, l[0], l[1] as u8, l[2]));
        assert!(!to.homage_receive(from_tag, l[0], l[1] as u8, l[2]));
    }
}

#[test]
fn homage_needs_two_local_records_and_survives_reload() {
    let (mut lord, mut vassal) = (world(), world());
    let terms = 40 + 10 * 64;
    assert!(!lord.homage_send(2, 3, terms, 0.0), "there is no offer to accept");
    assert!(vassal.homage_send(1, 1, terms, 100.0));
    assert!(vassal.homage_letters(1, 0).is_empty(), "the procession is still on the road");
    deliver_feudal(&mut vassal, 2, &mut lord, 1);
    assert!(lord.homage_send(2, 3, terms, 100.0));
    assert_eq!(vassal.liege_tag(), CROWN, "the reply is still on the road");
    deliver_feudal(&mut lord, 1, &mut vassal, 2);
    assert_eq!(vassal.liege_tag(), 1);
    assert_eq!(vassal.relation(1), 15);
    let restored = world_restore(&vassal.snapshot()).unwrap();
    assert_eq!(restored.state_hash(), vassal.state_hash());
    assert_eq!(restored.liege_tag(), 1);
    vassal.defiance_arrived(1);
    assert_eq!(vassal.liege_tag(), CROWN);
    assert!(lord.has_bond(2), "only his own command breaks his half");
    lord.hear(JK_DEFY, 2, false);
    assert!(!lord.has_bond(2));
}

#[test]
fn scutage_is_paid_once_and_charged_at_dispatch() {
    let (mut lord, mut vassal) = (world(), world());
    assert!(vassal.homage_send(1, 1, 680, 0.0));
    deliver_feudal(&mut vassal, 2, &mut lord, 1);
    assert!(lord.homage_send(2, 3, 680, 0.0));
    deliver_feudal(&mut lord, 1, &mut vassal, 2);
    assert!(!lord.homage_send(2, 5, 5 + 64 * 11, 0.0), "above the agreed quota");
    assert!(lord.homage_send(2, 5, 5 + 64 * 5, 0.0));
    deliver_feudal(&mut lord, 1, &mut vassal, 2);
    lord.stock[GD as usize] = 0;
    assert!(vassal.homage_send(1, 6, 0, 0.0));
    assert_eq!(vassal.stock[GD as usize], 250);
    assert!(!vassal.homage_send(1, 6, 0, 0.0));
    deliver_feudal(&mut vassal, 2, &mut lord, 1);
    assert_eq!(lord.stock[GD as usize], 50);
}

#[test]
fn sunday_treachery_against_kin_can_be_cleansed_by_penance() {
    let mut w = world();
    assert!(w.bishop_act(1));
    assert!(w.feudal_relatives(1, &[7]));
    w.bishop_add(-25);
    w.tick = 6 * DAY;
    w.declare_war(7);
    assert_eq!(w.honour(), 20);
    assert_eq!(w.bishop_flat(), [-85, 1, 1]);
    assert!(w.bishop_act(2));
    assert_eq!(w.bishop_flat(), [-20, 1, 0]);
    assert_eq!(w.stock[GD as usize], 0);
}

#[test]
fn promoting_a_fief_changes_its_yield_and_survives_reload() {
    let mut w = world();
    let site = terrain::neutrals(w.seed).iter().position(|p| p.0 == 2).unwrap();
    assert!(!w.fief_act(1, site as u32));
    w.neutral_done[site] = true;
    assert!(w.fief_act(1, site as u32));
    assert_eq!(w.fief_workers(), 1);
    let restored = world_restore(&w.snapshot()).unwrap();
    assert_eq!(w.state_hash(), restored.state_hash());
    let grain = w.stock[GR as usize];
    w.homage_day();
    assert_eq!(w.stock[GR as usize], grain + 14);
    assert!(w.fief_act(3, site as u32));
    assert!(!w.fief_act(3, site as u32));
    assert_eq!(w.fief_workers(), 0);
    assert_eq!((w.army[0], w.army[3]), (4, 1));
    let old = world_restore(&snapshot_at_layout(&w.snapshot(), b"FLWORLDM")).unwrap();
    assert!(old.fiefs_flat().is_empty());
}

#[test]
fn a_hostage_returns_once_and_breaking_the_peace_costs_the_pledged_soldier() {
    let (mut home, mut host) = (world(), world());
    home.army[0] = 4;
    assert!(home.treaty_set(1, TREATY_PEACE, 5));
    assert!(host.treaty_set(2, TREATY_PEACE, 5));
    assert!(home.homage_send(1, 22, 1, 0.0));
    deliver_feudal(&mut home, 2, &mut host, 1);
    assert_eq!(home.army[0], 3);
    assert!(!host.homage_send(2, 23, 1, 0.0));
    host.tick = 6 * DAY;
    home.tick = 6 * DAY;
    assert!(host.homage_send(2, 23, 1, 0.0));
    deliver_feudal(&mut host, 1, &mut home, 2);
    assert_eq!(home.army[0], 4);
    home.tick += 20 * DAY;
    assert!(home.treaty_set(1, TREATY_PEACE, 5));
    assert!(home.homage_send(1, 22, 1, 0.0));
    home.defiance_arrived(1);
    assert_eq!(home.honour(), 20);
    assert_eq!(home.army[0], 3);
    assert!(home.hostage_flat().is_empty());
}

#[test]
fn the_dukes_claim_needs_two_counts_and_two_loyalist_victories() {
    let mut duke = world();
    duke.realm.title = 3;
    duke.crown_siege.siege_since = 1;
    assert_eq!(duke.feudal_claim_crown(), -3);
    for tag in [2, 3, 4] {
        let mut vassal = world();
        vassal.tick = duke.tick;
        assert!(vassal.homage_send(1, 1, 680, 0.0));
        deliver_feudal(&mut vassal, tag, &mut duke, 1);
        assert!(duke.homage_send(tag, 3, 680, 0.0));
        deliver_feudal(&mut duke, 1, &mut vassal, tag);
        if tag != 4 {
            vassal.realm.title = 2;
            assert!(vassal.homage_send(1, 28, 2, 0.0));
            deliver_feudal(&mut vassal, tag, &mut duke, 1);
        }
    }
    assert_eq!(duke.feudal_claim_crown(), 0);
    assert_eq!(duke.loyalist_round(), 1);
    assert_eq!(duke.crown_turn_back(), -1);
    assert_eq!(duke.crown_war_flat()[8], 0);
    duke.loyalist_result(true);
    assert_eq!(duke.loyalist_round(), 2);
    assert_eq!(duke.crown_war_flat()[8], 0);
    duke.loyalist_result(true);
    assert_eq!(duke.loyalist_round(), 0);
    assert_eq!(duke.crown_war_flat()[8], 1);
}

#[test]
fn a_robbed_scutage_cart_cannot_be_credited() {
    let (mut lord, mut vassal) = (world(), world());
    assert!(vassal.homage_send(1, 1, 680, 0.0));
    deliver_feudal(&mut vassal, 2, &mut lord, 1);
    assert!(lord.homage_send(2, 3, 680, 0.0));
    deliver_feudal(&mut lord, 1, &mut vassal, 2);
    assert!(lord.homage_send(2, 5, 5 + 64 * 5, 0.0));
    deliver_feudal(&mut lord, 1, &mut vassal, 2);
    assert!(vassal.homage_send(1, 6, 0, 0.0));
    assert_eq!(&vassal.caravans_flat()[..3], &[i32::from(GD), 50, 1]);
    let cart = vassal.caravans.remove(0);
    vassal.payment_robbed(&cart);
    vassal.tick += DAY;
    assert!(vassal.homage_letters(1, 1).is_empty());
}

#[test]
fn crossed_offers_cannot_make_each_village_the_lord_of_the_other() {
    let (mut a, mut b) = (world(), world());
    assert!(a.homage_send(2, 1, 680, 0.0));
    assert!(b.homage_send(1, 1, 680, 0.0));
    assert!(!b.homage_send(3, 1, 680, 0.0));
    deliver_feudal(&mut a, 1, &mut b, 2);
    deliver_feudal(&mut b, 2, &mut a, 1);
    assert!(!a.homage_send(2, 3, 680, 0.0));
    assert!(!b.homage_send(1, 3, 680, 0.0));
    assert!(a.homage_send(2, 31, 1, 0.0));
    deliver_feudal(&mut a, 1, &mut b, 2);
    assert!(a.homage_send(2, 3, 680, 0.0));
    deliver_feudal(&mut a, 1, &mut b, 2);
    assert_eq!(b.liege_tag(), 1);
    assert_eq!(a.liege_tag(), CROWN);
}

#[test]
fn the_bishop_can_take_homage_and_protect_his_vassals() {
    let (mut ward, mut attacker) = (world(), world());
    assert!(!ward.bishop_act(3));
    ward.realm.title = 1;
    ward.realm.charters.push(realm::CH_PIETY);
    ward.bishop_add(30);
    assert!(ward.bishop_act(3));
    assert_eq!(ward.liege_tag(), -2);
    assert!(world_restore(&ward.snapshot()).unwrap().bishop_vassal());
    assert!(attacker.feudal_relatives(4, &[7]));
    attacker.bishop_add(-25);
    attacker.declare_war(7);
    assert!(attacker.feudal_excommunicated());
    assert!(ward.bishop_act(4));
    assert_eq!(ward.liege_tag(), CROWN);
}

#[test]
fn actual_guest_service_consumes_the_summons_once() {
    let (mut lord, mut vassal) = (world(), world());
    assert!(vassal.homage_send(1, 1, 680, 0.0));
    deliver_feudal(&mut vassal, 2, &mut lord, 1);
    assert!(lord.homage_send(2, 3, 680, 0.0));
    deliver_feudal(&mut lord, 1, &mut vassal, 2);
    assert!(lord.homage_send(2, 5, 5 + 64 * 5, 0.0));
    deliver_feudal(&mut lord, 1, &mut vassal, 2);
    assert!(lord.host_guests(2, &[5, 0, 0, 0, 0, 0]));
    assert_eq!(lord.bonds_flat()[4], 5);
    assert_eq!(lord.release_guests(2)[0], 5);

    let gold = lord.stock[GD as usize];
    assert!(lord.homage_receive(2, 2, 6, 50));
    assert!(lord.homage_receive(2, 3, 7, 0));
    assert_eq!(lord.stock[GD as usize], gold);
    assert_eq!(lord.bonds_flat()[3..5], [0, 5]);
    assert!(lord.host_guests(2, &[5, 0, 0, 0, 0, 0]));
    assert_eq!(lord.bonds_flat()[4..6], [5, 0]);
}

#[test]
fn the_longest_scutage_cart_survives_reload_on_the_road() {
    let (mut lord, mut vassal) = (world(), world());
    assert!(vassal.homage_send(1, 1, 680, 0.0));
    deliver_feudal(&mut vassal, 2, &mut lord, 1);
    assert!(lord.homage_send(2, 3, 680, 0.0));
    deliver_feudal(&mut lord, 1, &mut vassal, 2);
    assert!(lord.homage_send(2, 5, 5 + 64 * 5, 0.0));
    deliver_feudal(&mut lord, 1, &mut vassal, 2);
    assert!(vassal.homage_send(1, 6, 0, 3000.0));
    assert!(vassal.caravans_flat()[3] > 10 * DAY as i32);
    let restored = world_restore(&vassal.snapshot()).unwrap();
    assert_eq!(restored.caravans_flat(), vassal.caravans_flat());
    assert_eq!(restored.state_hash(), vassal.state_hash());
}

#[test]
fn granting_a_tower_preserves_its_kind_and_moves_its_defence() {
    let (mut lord, mut vassal) = (world(), world());
    let site = terrain::neutrals(lord.seed).iter().position(|p| p.0 == 2).unwrap();
    lord.neutral_done[site] = true;
    assert!(lord.fief_act(2, site as u32));
    assert!(vassal.homage_send(1, 1, 680, 0.0));
    deliver_feudal(&mut vassal, 2, &mut lord, 1);
    assert!(lord.homage_send(2, 3, 680, 0.0));
    deliver_feudal(&mut lord, 1, &mut vassal, 2);
    assert!(lord.homage_send(2, 16, site as i32, 0.0));
    deliver_feudal(&mut lord, 1, &mut vassal, 2);
    assert_eq!(vassal.fief_kind(site as u32), 2);
    assert!(lord.homage_receive(3, 1, 25, site as i32));
    assert!(!lord.homage_send(3, 26, site as i32, 0.0));
    assert!(vassal.homage_receive(3, 1, 25, site as i32));
    assert!(vassal.homage_inbox().chunks_exact(4).any(|l| l[1] == 25));
}

#[test]
fn offline_vassals_can_replay_wedding_and_defiance_after_reload() {
    let (mut sender, mut recipient) = (world(), world());
    sender.rel_add(2, 40);
    assert_eq!(sender.journey_start(JK_MARRIAGE, 2, 0, 0.0), 0);
    until_arrived(&mut sender);
    assert_eq!(sender.journey_start(JK_DEFY, 2, 0, 0.0), 0);
    until_arrived(&mut sender);
    assert!(!recipient.married_to(1));
    let mut sender = world_restore(&sender.snapshot()).unwrap();
    let news = sender.homage_letters(2, 0);
    assert_eq!(news.chunks_exact(3).map(|dispatch| dispatch[1]).collect::<Vec<_>>(), [34, 32]);
    assert!(recipient.homage_receive(1, news[0], news[1] as u8, news[2]));
    assert!(recipient.married_to(1));
    deliver_feudal(&mut sender, 1, &mut recipient, 2);
    assert!(!recipient.married_to(1));
    assert!(recipient.feudal_peace_broken(1), "incoming defiance must also stop the inferred peace");
}
