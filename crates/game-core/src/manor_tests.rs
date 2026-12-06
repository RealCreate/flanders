//! The manor (see manor.rs): villeins and free tenants, the demesne, boon-work, dues, the custom of the manor and grievances, the court and manumission,
//! flight to a chartered town and the demand for the runaways' return, the labourers after a plague, the peasants' revolt; its snapshot, hash and replay.
use super::*;
use crate::manor::*;

fn village() -> World {
    let mut w = World::new(1337, 0, 0);
    w.stock = [3000; N_RES]; w.population = 30; w.tick = 5 * DAY;
    for k in [HOUSE, HOUSE, HOUSE, HOUSE, HOUSE, WELL, CHAPEL, PARK, MARKET] { put(&mut w, k); }
    w.stock = [600; N_RES]; w.stock[GD as usize] = 100;
    w
}
/// Place a building on the first free spot of rings round the hall.
fn put(w: &mut World, k: u8) -> usize {
    for r in [14, 22, 30, 38, 46, 54] { for a in 0..16 { let t = a as f32 * 0.3927; let i = w.place(k, (t.cos() * r as f32) as i32, (t.sin() * r as f32) as i32, 0); if i > 0 { return i as usize; } } }
    panic!("no room for a {k}");
}
/// To the start of the next day, and the day's rule (realm.rs, which runs the manor's day).
fn next_day(w: &mut World) { w.tick = (w.tick / DAY + 1) * DAY; w.realm_step(); }
fn to_day(w: &mut World, d: u64) { while w.tick / DAY < d { next_day(w); } }
fn has_event(w: &World, a: i32) -> bool { w.events.chunks(4).any(|e| e[0] == EV_MANOR && e[1] == a) }
fn gold(w: &World) -> i32 { w.stock[GD as usize] }
fn court(w: &mut World) -> usize { put(w, COURTHOUSE) }

#[test]
fn a_village_starts_with_seven_villeins_in_ten_and_births_keep_the_share() {
    let mut w = village();
    assert_eq!(w.manor.villein_pm, VILLEIN_START); assert_eq!(w.villeins(), 21);
    let f = w.manor_flat(); assert_eq!((f[0], f[1], f[2]), (70, 21, 9));
    w.born_n(10); assert_eq!(w.villeins(), 28, "children are born into their parents' status");
    assert_eq!(w.manor_happy(), 0, "nothing levied, no custom, no grievance: today's village");
    assert_eq!(w.manor_rent_pct(), 100); assert_eq!(w.manor_pace(FARM), 0);
}

#[test]
fn the_demesne_trades_rent_for_week_work() {
    let mut w = village(); let _farm = put(&mut w, FARM);
    let (h0, pace0) = (w.happiness(), w.realm_pace(FARM, 50));
    assert_eq!(w.realm_act(6, 2), 0); assert_eq!(w.manor.demesne, 2);
    assert_eq!(w.manor_pace(FARM), DEMESNE_PACE * 2 * 700 / 1000, "farms work faster on the lord's demesne");
    assert!(w.realm_pace(FARM, 50) > pace0); assert_eq!(w.manor_pace(HOUSE), 0, "a house has no week-work");
    assert_eq!(w.manor_rent_pct(), 100 - (DEMESNE_RENT * 2 * 700 / 1000) as i64, "the demesne pays no rent");
    assert_eq!(w.happiness() as i32, h0 as i32 - DEMESNE_HAPPY * 2 * 7 / 10, "and the villeins grumble");
    w.manor.commuted = true;
    assert_eq!(w.manor_pace(FARM), DEMESNE_PACE * 2 * 700 / 1000 / 2, "commuted service: half the week-work");
    assert_eq!(w.realm_act(6, 4), -1); assert_eq!(w.realm_act(6, -1), -1);
}

#[test]
fn boon_work_doubles_the_harvest_for_three_days_and_a_second_is_above_custom() {
    let mut w = village();
    w.tick = 2 * DAY; assert_eq!(w.season(), 0); assert_eq!(w.realm_act(8, 1), -4, "no harvest in spring");
    to_day(&mut w, 12); assert_eq!(w.season(), 1); assert!(w.manor.custom.is_some());
    let h0 = w.happiness();
    assert_eq!(w.realm_act(8, 1), 0); assert!(has_event(&w, M_BOON));
    assert_eq!(w.realm_pace(FARM, 50), 200, "twice the pace at the harvest"); assert_eq!(w.realm_pace(MARKET, 50), 100);
    assert_eq!(w.happiness() as i32, h0 as i32 - BOON_HAPPY * 7 / 10, "the villeins pay for it");
    assert_eq!(w.realm_act(8, 1), -4, "not while one runs"); assert_eq!(w.manor.grievances, 0, "one boon a year is custom");
    to_day(&mut w, 16); assert_eq!(w.realm_pace(FARM, 50), 100, "over after three days");
    assert_eq!(w.realm_act(8, 1), 0); assert_eq!(w.manor.grievances, 1, "a second boon in a year is a grievance");
}

#[test]
fn dues_bring_coin_from_births_deaths_mills_and_ovens_and_cost_happiness() {
    let mut w = village();
    let h0 = w.happiness();
    assert_eq!(w.realm_act(7, (DUE_MERCHET | DUE_HERIOT) as i32), 0);
    assert_eq!(w.happiness() as i32, h0 as i32 - (DUE_HAPPY[0] * 7 + DUE_HAPPY[1] * 7) / 10);
    w.born_n(4); assert_eq!(w.manor.acc, 4 * MERCHET * 700 / 1000, "merchet for every birth");
    w.kill(2, DIED_OLD, 1); assert_eq!(w.manor.acc, 4 * MERCHET * 700 / 1000 + 2 * HERIOT * 700 / 1000, "heriot for every death");
    let acc = w.manor.acc; let g = gold(&w); next_day(&mut w);
    assert_eq!(gold(&w), g + (acc / 100) as i32, "the dues reach the chest once a day"); assert!(w.manor.acc < 100);
    // the mill and oven fees: a toll a day from every staffed waterwheel and bakery
    let mut w = village(); let b = put(&mut w, BAKERY); w.buildings[b].staff = 1;
    assert_eq!(w.realm_act(7, DUE_OVEN as i32), 0);
    let g = gold(&w); next_day(&mut w);
    assert_eq!(gold(&w), g + (w.villeins() as u64 * OVEN_FEE / 100) as i32, "the oven fee");
    w.buildings[b].staff = 0; let g = gold(&w); next_day(&mut w); assert!(gold(&w) - g <= 1, "an idle oven takes nothing");
    assert_eq!(w.realm_act(7, 16), -1);
}

#[test]
fn the_custom_is_fixed_on_day_ten_and_raising_above_it_breeds_grievances() {
    let mut w = village();
    assert_eq!(w.realm_act(7, DUE_MILL as i32), 0, "levied before the custom is fixed");
    assert_eq!(w.manor.above_custom(), 0); assert_eq!(w.manor.grievances, 0, "nothing is above a custom that is not fixed yet");
    to_day(&mut w, CUSTOM_DAY); assert_eq!(w.manor.custom, Some((0, DUE_MILL)), "the mill fee became custom"); assert!(has_event(&w, M_CUSTOM));
    let h0 = w.happiness() as i32;
    assert_eq!(w.realm_act(6, 1), 0, "a step of demesne above custom");
    assert_eq!(w.manor.above_custom(), 1); assert_eq!(w.manor.grievances, 1, "the raise is a grievance");
    assert_eq!(w.happiness() as i32, h0 - DEMESNE_HAPPY * 7 / 10 - ABOVE_CUSTOM_HAPPY - GRIEVANCE_HAPPY);
    // while it stands, resentment builds; when it is lowered again it fades slowly
    let day0 = w.tick / DAY; to_day(&mut w, day0 + RESENT_DAYS); assert_eq!(w.manor.grievances, 2, "another grievance after a few days");
    assert_eq!(w.realm_act(6, 0), 0); assert_eq!(w.manor.grievances, 2, "lowering back to custom takes no grievance away");
    to_day(&mut w, day0 + RESENT_DAYS + 2 * GRIEVANCE_FADE_DAYS + 1); assert_eq!(w.manor.grievances, 0, "they fade, one every ten days");
    // lowering below custom: a good lord, once for each new low
    let h1 = w.happiness() as i32;
    assert_eq!(w.realm_act(7, 0), 0); assert!(has_event(&w, M_GOOD_LORD)); assert_eq!(w.happiness() as i32, h1 + DUE_HAPPY[2] * 7 / 10 + GOOD_LORD_HAPPY);
    w.events.clear(); w.realm_act(7, DUE_MILL as i32); w.realm_act(7, 0); assert!(!has_event(&w, M_GOOD_LORD), "not again for the same low");
}

#[test]
fn the_manor_court_fines_settles_a_grievance_and_frees_villeins_for_coin() {
    let mut w = village();
    assert_eq!(w.realm_act(9, 0), -3, "manumission at the manor court only");
    court(&mut w); w.manor.grievances = 3; w.manor.fade_at = u64::MAX;
    while (w.tick / DAY) % 7 != COURT_DAY - 1 { next_day(&mut w); }
    let g = gold(&w); next_day(&mut w);
    assert!(has_event(&w, M_COURT)); assert_eq!(w.manor.grievances, 2, "a court day settles one grievance");
    assert_eq!(gold(&w), g + (w.population / COURT_FINE_HEADS) as i32, "and brings its fines"); assert_eq!(w.manor.courts, 1);
    // manumission
    let (v, g, pace) = (w.villeins(), gold(&w), w.realm_pace(FARM, 50));
    assert_eq!(w.realm_act(9, 0), 0); assert!(has_event(&w, M_MANUMIT));
    let freed = v - w.villeins(); assert_eq!(freed, 3, "a tenth of the people");
    assert_eq!(gold(&w), g + freed as i32 * MANUMIT_PRICE, "each buys his freedom");
    assert_eq!(w.manor_pace(FARM), 1, "free tenants work harder"); assert!(w.realm_pace(FARM, 50) >= pace);
    assert_eq!(w.realm_act(9, 0), -4, "once a court week"); next_day(&mut w); assert_eq!(w.realm_act(9, 0), -4);
    for _ in 0..7 { next_day(&mut w); } assert_eq!(w.realm_act(9, 0), 0);
    w.manor.villein_pm = 0; w.manor.manumit_day = 0; assert_eq!(w.realm_act(9, 0), -5, "nobody left to free");
}

#[test]
fn the_unhappy_run_villeins_first_to_a_chartered_town_and_may_be_demanded_back() {
    let mut w = village(); w.tick = 10 * DAY; w.realm.tax = realm::TAX_HIGH; w.realm.rations = realm::RATIONS_LEAN; w.realm.long_hours = true;
    for &(f, _) in FOODS.iter() { w.stock[f as usize] = 0; } w.mood = -30; w.mood_until = u64::MAX;
    assert!(w.happiness() < realm::UNREST);
    let (pop, v) = (w.population, w.villeins());
    next_day(&mut w);
    assert_eq!(w.population, pop - 1, "one leaves a day, as before"); assert_eq!(w.villeins(), v - 1, "and it is a villein");
    assert_eq!(w.manor_runaways(), 1); assert!(has_event(&w, M_FLED));
    // the page names the town they ran to; the town takes them in with its own command
    let (me, town) = (3, 9);
    assert_eq!(w.manor_flee(town, 2), -2, "only those who ran"); assert_eq!(w.manor_flee(town, 1), 0); assert_eq!(w.manor_runaways(), 0); assert_eq!(w.manor_fled_to(town), 1);
    let mut t = village(); let tp = t.population;
    assert_eq!(t.manor_sent_to(town), 0);
    assert_eq!(t.manor_harbour(me, 1), 0); assert_eq!(t.population, tp + 1, "a newcomer in the town"); assert_eq!(t.manor_harboured(me), 1);
    // our bailiff rides to demand them back
    assert_eq!(w.journey_start(JK_RECLAIM, town, 2, 100.0), -1, "only those who went there"); assert_eq!(w.journey_start(JK_RECLAIM, 5, 1, 100.0), -1);
    assert_eq!(w.journey_start(JK_RECLAIM, town, 1, 100.0), 0); assert_eq!(w.journeys_flat()[0], JK_RECLAIM as i32);
    // the town's lord decides: he gives them back...
    assert!(t.manor_would_return(me), "a computer town returns them while it thinks no ill of us");
    assert_eq!(t.manor_give_back(me, 2), -2); assert_eq!(t.manor_give_back(me, 1), 0); assert_eq!(t.population, tp); assert_eq!(t.manor_gave_back(me), 1);
    let (pop, v) = (w.population, w.villeins());
    assert_eq!(w.manor_got_back(town, 2), -2); assert_eq!(w.manor_got_back(town, 1), 0);
    assert_eq!(w.population, pop + 1); assert_eq!(w.villeins(), v + 1, "a villein again"); assert_eq!(w.manor_fled_to(town), 0);
    // ...or keeps them, and we hold it against him
    let mut k = village(); assert_eq!(k.manor_keep(me, 1), 0); assert_eq!(k.relation(me), HARBOUR_OPINION);
    k.rel_add(me, -20); assert!(!k.manor_would_return(me), "a computer town that thinks ill of us keeps them");
}

#[test]
fn many_grievances_make_villeins_run_even_from_a_fair_village() {
    let mut w = village(); w.tick = 12 * DAY; w.manor.grievances = FLIGHT_GRIEVANCES; w.manor.fade_at = u64::MAX; w.mood = -15; w.mood_until = u64::MAX;
    let hap = w.happiness(); assert!(hap >= realm::UNREST && hap < FLIGHT_HAPPY, "between unrest and content ({hap})");
    let pop = w.population; next_day(&mut w); next_day(&mut w);
    assert_eq!(w.population, pop - 1, "one every other day"); assert_eq!(w.manor_runaways(), 1);
}

#[test]
fn after_a_plague_the_labourers_ask_for_commutation_or_get_a_statute() {
    let start = || { let mut w = village(); w.tick = 12 * DAY; w.plague_start = 3 * DAY; w.plague_end = 11 * DAY; next_day(&mut w); w };
    let mut w = start();
    assert!(has_event(&w, M_LABOUR)); assert_eq!(w.choice_flat()[..2], [CH_COMMUTATION as i32, 3]); assert!(w.plague_or_scarcity());
    w.realm_act(6, 2); let (pace, h) = (w.manor_pace(FARM), w.happiness() as i32);
    let g = gold(&w);
    assert_eq!(w.choose(0), 0, "grant"); assert!(w.manor.commuted); assert!(has_event(&w, M_COMMUTED));
    assert!(w.manor_pace(FARM) < pace, "the demesne's output falls"); assert_eq!(w.happiness() as i32, h + GOOD_LORD_HAPPY, "a good lord");
    next_day(&mut w); assert!(gold(&w) < g, "the free tenants' higher wages");
    let mut w = start(); let h = w.happiness() as i32;
    assert_eq!(w.choose(1), 0, "a Statute of Labourers"); assert_eq!(w.manor.grievances, STATUTE_GRIEVANCES); assert!(!w.manor.commuted);
    assert_eq!(w.happiness() as i32, h - STATUTE_HAPPY - GRIEVANCE_HAPPY * STATUTE_GRIEVANCES as i32);
    let mut w = start(); assert_eq!(w.choice_options(), 3); assert_eq!(w.choose(2), 0, "left too long, the last option is taken: ignored");
    assert_eq!(w.manor.labour, 4); assert_eq!(w.manor.grievances, 1);
    let mut w = start(); w.choose(1); to_day(&mut w, 12 + SEASON_DAYS + 1); assert!(!w.plague_or_scarcity(), "the season of scarce labour ends");
}

fn rising() -> World {
    let mut w = village(); w.tick = 14 * DAY; w.realm.tax = realm::TAX_HIGH; w.manor.grievances = REVOLT_GRIEVANCES; w.manor.fade_at = u64::MAX;
    w.plague_start = 3 * DAY; w.plague_end = 13 * DAY; w.manor.plague_seen = w.plague_start; w.manor.labour = 3; w.manor.labour_until = 20 * DAY;
    w.manor.custom = Some((0, 0)); w.manor.dues = DUE_HERIOT;
    next_day(&mut w); w
}

#[test]
fn grievances_high_taxes_and_a_plague_start_a_peasants_revolt() {
    let mut calm = village(); calm.tick = 14 * DAY; calm.manor.grievances = REVOLT_GRIEVANCES; calm.manor.fade_at = u64::MAX; next_day(&mut calm);
    assert!(calm.manor.revolt.is_none(), "no revolt without high taxes and a plague");
    let w = rising();
    let r = w.manor.revolt.expect("a revolt"); assert!(has_event(&w, M_REVOLT));
    assert_eq!(r.rebels, (w.villeins() / 5).max(4)); assert_eq!(r.demands, DEMAND_CUSTOM | DEMAND_TAXES | DEMAND_COMMUTE | DEMAND_FREEDOM);
    assert_eq!(w.choice_flat()[..2], [CH_REVOLT as i32, 2]);
    let b = w.battle.as_ref().expect("a fight at home"); assert_eq!(b.tag, 0);
    let hall = (w.buildings[0].x, w.buildings[0].y);
    for u in b.units.iter().filter(|u| u.side == 1) {
        assert!((u.x - hall.0).hypot(u.y - hall.1) < 40.0, "the rebels rise inside the village");
        assert!(u.maxhp < Unit::new(1, 0, 0.0, 0.0, 0.0).maxhp, "weak: villagers with pitchforks");
    }
    assert_eq!(w.bribe_price(), -1, "rebels want their demands met, not coin");
}

#[test]
fn meeting_the_demands_ends_a_revolt_without_blood() {
    let mut w = rising(); let (pop, dead) = (w.population, w.died.iter().sum::<u32>());
    assert_eq!(w.choose(0), 0); assert!(has_event(&w, M_REVOLT_MET));
    assert_eq!(w.realm.tax, 0, "taxes back to normal"); assert_eq!(w.manor.dues, 0, "dues back to custom"); assert!(w.manor.commuted); assert!(w.manor.villein_pm < VILLEIN_START);
    assert_eq!(w.manor.grievances, 0);
    for _ in 0..200 { w.step(); w.stock[GR as usize] = 3000; if w.battle.is_none() { break; } }
    assert!(w.battle.is_none(), "the rebels go home"); assert!(w.manor.revolt.is_none());
    assert_eq!(w.died.iter().sum::<u32>(), dead, "nobody died"); assert!(w.population >= pop - 1);
}

#[test]
fn a_refused_revolt_is_fought_and_a_crushed_one_halves_the_grievances() {
    let mut w = rising(); w.army = [30, 10, 0, 0, 0, 0];
    let mut w2 = world_restore(&w.snapshot()).unwrap();
    w.events.clear();
    // fought out: the battle runs without an answer, and the rebels who fall were villagers
    let war_dead = w.died[DIED_WAR];
    for _ in 0..400 { w.step(); w.stock[GR as usize] = 3000; if w.battle.is_none() { break; } }
    assert!(w.battle.is_none()); assert!(w.manor.revolt.is_none()); assert!(w.choice.is_none_or(|c| c.0 != CH_REVOLT), "the demands are void");
    assert!(has_event(&w, M_REVOLT_CRUSHED), "thirty spearmen crush a band of peasants");
    assert!(w.died[DIED_WAR] > war_dead, "rebels died"); assert!(w.manor.grievances <= REVOLT_GRIEVANCES / 2 + 1);
    // the same revolt refused by the decision
    assert_eq!(w2.choose(1), 0); assert!(w2.manor.revolt.is_some(), "refused: it is fought");
}

/// The balance target (FEUDAL-PLAN.md 4): one step above custom gains in the short run and loses in the long run. Two copies of a village with a working bakery
/// are ruled day by day; one levies the oven fee the day after the custom was fixed without it. The lord's income is the rent (the tax of `step`, worked out from
/// the same formula a day at a time), the dues and the fines.
#[test]
fn one_step_above_custom_pays_at_first_and_costs_in_the_long_run() {
    let base = || {
        let mut w = village(); let b = put(&mut w, BAKERY); w.buildings[b].staff = 1;
        to_day(&mut w, CUSTOM_DAY + 1); w
    };
    let day_income = |w: &mut World| -> i64 {
        let g = gold(w) as i64; let rent = w.population as i64 * (50 + w.happiness() as i64) * w.tax_pct() as i64 * w.manor_rent_pct() / 100 * (DAY / 10) as i64 / 100_000;
        next_day(w); w.stock[GD as usize] = w.stock[GD as usize].min(2000); gold(w) as i64 - g.min(2000) + rent
    };
    let (mut keep, mut raise) = (base(), base());
    let h = keep.happiness(); assert!(h > realm::UNREST + 15, "a contented village to start with ({h})");
    assert_eq!(raise.realm_act(7, DUE_OVEN as i32), 0); assert_eq!(raise.manor.above_custom(), 1);
    let (mut a, mut b) = (0i64, 0i64); let (mut short, mut long, mut best, mut even) = (0, 0, 0, 0);
    for d in 1..=60 {
        a += day_income(&mut keep); b += day_income(&mut raise);
        if d == 5 { short = b - a; }
        if d == 60 { long = b - a; }
        if b - a > best { best = b - a; } if even == 0 && d > 5 && b < a { even = d; }
    }
    eprintln!("one step above custom: {short:+} coins after 5 days (best {best:+}), behind from day {even}, {long:+} after 60; grievances {}, people {} vs {}", raise.manor.grievances, raise.population, keep.population);
    assert!(short > 0, "the raise pays in the short run ({short})");
    assert!(long < 0, "and costs in the long run ({long})");
}

#[test]
fn the_manor_survives_a_snapshot_and_is_hashed() {
    let mut w = village(); court(&mut w); w.realm_act(6, 1); w.realm_act(7, 5); to_day(&mut w, 12); w.realm_act(6, 2); w.manor.runaways = 3; w.manor_flee(9, 2);
    let back = world_restore(&w.snapshot()).expect("restores");
    assert_eq!(back.manor, w.manor); assert_eq!(back.state_hash(), w.state_hash()); assert!(back.snapshot() == w.snapshot());
    let changes: [fn(&mut World); 6] = [|w| w.manor.villein_pm -= 1, |w| w.manor.grievances += 1, |w| w.manor.custom = None, |w| w.manor.runaways += 1, |w| w.manor.fled[0].1 += 1, |w| w.manor.commuted = true];
    for c in changes { let mut o = world_restore(&w.snapshot()).unwrap(); c(&mut o); assert_ne!(o.state_hash(), w.state_hash(), "every field is in the hash"); }
    let spoils: [fn(&mut World); 6] = [|w| w.manor.villein_pm = 1001, |w| w.manor.demesne = 4, |w| w.manor.dues = 16, |w| w.manor.got_back.push((9, 5)), |w| w.manor.fled.push((0, 1)), |w| w.manor.revolt = Some(Revolt::default())];
    for s in spoils { let mut bad = world_restore(&w.snapshot()).unwrap(); s(&mut bad); assert!(world_restore(&bad.snapshot()).is_none(), "nonsense is refused"); }
    // in the middle of a revolt
    let w = rising(); let back = world_restore(&w.snapshot()).expect("a revolt restores"); assert_eq!(back.manor, w.manor); assert_eq!(back.state_hash(), w.state_hash());
}

/// Turn a snapshot of the newest layout into one of layout L: the manor's block is dropped.
fn as_layout_l(bytes: &[u8]) -> Vec<u8> {
    let n = bytes.len(); let len = u32::from_le_bytes(bytes[n - 4..].try_into().unwrap()) as usize;
    let mut v = bytes[..n - 4 - len].to_vec(); v[..8].copy_from_slice(b"FLWORLDL"); v
}

#[test]
fn a_snapshot_from_before_the_manor_loads_as_todays_village() {
    let mut w = village(); to_day(&mut w, 30);
    let mut changed = world_restore(&w.snapshot()).unwrap(); changed.manor.dues = DUE_MILL;
    let back = world_restore(&as_layout_l(&changed.snapshot())).expect("an older snapshot restores");
    assert_eq!(back.manor, Manor::default(), "seven villeins in ten, nothing levied, no custom yet");
    let mut b = back; next_day(&mut b); assert_eq!(b.manor.custom, Some((0, 0)), "the custom is fixed the next day: nothing, as the village was ruled before");
    assert_eq!(b.manor_happy(), 0);
}

#[test]
fn the_manor_replays_the_same() {
    let run = || {
        let mut w = village(); court(&mut w); put(&mut w, BAKERY);
        w.cheat(3, 0, 0);
        for t in 0..(30 * DAY) {
            match t {
                100 => { w.realm_act(7, (DUE_OVEN | DUE_MERCHET) as i32); }
                3000 => { w.realm_act(6, 2); }
                3600 => { w.realm_act(8, 1); }
                4000 => { w.realm_act(9, 0); w.realm.tax = realm::TAX_HIGH; }
                5000 => { w.start_plague(); }
                _ => {}
            }
            if t % 500 == 0 && w.choice.is_some() { w.choose(0); }
            w.step(); w.stock[GR as usize] = w.stock[GR as usize].max(500);
        }
        (w.state_hash(), w.manor.clone(), w.population)
    };
    let a = run(); assert_eq!(a, run());
}

#[test]
#[ignore]
fn explore_manor_balance() {
    let mut w = village(); let b = put(&mut w, BAKERY); w.buildings[b].staff = 1;
    eprintln!("happiness {} eff {} cap {} pop {} villeins {}", w.happiness(), w.eff, w.capacity(), w.population, w.villeins());
}
