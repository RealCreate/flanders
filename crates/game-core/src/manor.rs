//! The manor: phase 3 of the feudal realm (docs/FEUDAL-PLAN.md 3.8, "Phase 3 as built"). The people of the village are free tenants and villeins, and the lord
//! takes services and dues from the villeins within the limits of the custom of the manor.
//!
//! The rules, in one place (every peer runs them identically: they depend only on this world's own state, the clock and the commands its owner signed; nothing
//! here draws from the village's random stream):
//! * **Villeins and free tenants** are a share (`villein_pm`, per mille, 700 at the start), not individuals. Births and newcomers keep the share; flight,
//!   manumission and fugitives brought back change it. The page gives each named villager a status from a hash of its id, so the count shown matches the share.
//! * **Week-work and the demesne** (`realm_act` 6, `demesne` 0..3 steps of 25%): villeins work the lord's demesne without pay. Farms and workshops work
//!   `DEMESNE_PACE`% faster a step (times the villein share), and the tenants' rent (the tax) is `DEMESNE_RENT`% lower a step (the demesne pays none).
//!   Each step costs `DEMESNE_HAPPY` happiness (times the villein share). After commutation (below) both are halved.
//! * **Boon-work** (`realm_act` 8): in summer and autumn the lord calls the villeins to the harvest: farms work twice as fast for `BOON_DAYS` days and
//!   happiness falls by `BOON_HAPPY` (times the villein share) while it lasts. One boon a year is custom; a second is a raise above custom.
//! * **Dues** (`realm_act` 7, a mask of `DUE_*`): merchet (a little coin for every birth), heriot (for every death), mill and oven fees (each staffed
//!   waterwheel and bakery takes a toll a day from the villeins). Each due levied costs `DUE_HAPPY` (times the villein share). Dues are paid into
//!   `acc` (hundredths of a coin) and reach the chest once a day.
//! * **Custom of the manor**: on day `CUSTOM_DAY` the demesne and the dues in force are fixed as custom. Every step above it (a demesne step, a due
//!   not in custom) costs `ABOVE_CUSTOM_HAPPY` more, the raise itself is a **grievance**, and while the burden stands above custom another grievance
//!   builds every `RESENT_DAYS` days for every step. Grievances cost `GRIEVANCE_HAPPY` each and fade one every `GRIEVANCE_FADE_DAYS` days. Lowering the
//!   burden to a new low below custom is remembered as a **good lord** (`GOOD_LORD_HAPPY` for `GOOD_LORD_DAYS` days). Old saves and new villages before
//!   day 10 have no custom yet; it is fixed at the first day on or after `CUSTOM_DAY`.
//! * **The manor court** (a Courthouse): every seventh day (day % 7 == 3) the court sits: fines bring `pop / COURT_FINE_HEADS` coins and one grievance
//!   is settled. **Manumission** (`realm_act` 9, a Courthouse, once a court week): a tenth of the people (`MANUMIT_PM`) who are villeins are freed and
//!   each pays `MANUMIT_PRICE`. Free tenants are 10% more productive: every share freed below the starting 70% adds a tenth of itself to every workplace's pace.
//! * **Flight**: when the village is unhappy (below `UNREST`) the one who leaves each day is a villein while there are villeins (as before, one a day), and
//!   when grievances reach `FLIGHT_GRIEVANCES` a villein runs every other day while happiness is below `FLIGHT_HAPPY`. Runaways wait in `runaways` until the
//!   page names the chartered town they ran to (`manor_flee`, the `manor` op kind 1); that town takes them in as newcomers with its own command
//!   (`manor_harbour`). The lord may demand them back (a journey, `JK_RECLAIM`); the town's lord decides (`manor_give_back` / `manor_keep`), and the
//!   fugitives come home with our command (`manor_got_back`). A town that keeps them is resented (`OP_HARBOURED`, in the town's own world).
//! * **After the plague**: when an outbreak ends, labour is scarce for a season (`SEASON_DAYS`): villeins ask for commutation and free tenants for higher
//!   wages (`CH_COMMUTATION`): grant (week-work commuted to rent for good, the free tenants paid `WAGE_HEADS` a day for the season, a good lord), impose a
//!   Statute of Labourers (no wages, `STATUTE_GRIEVANCES` grievances, `STATUTE_HAPPY` for the season), or ignore them (one grievance).
//! * **The peasants' revolt**: grievances at `REVOLT_GRIEVANCES` or more, high taxes, and a plague or its season of scarce labour start a revolt: a band
//!   of weak rebels (spearmen at `REBEL_HP_PCT`% of their hit points, one for every five villeins, at least four) rises inside the village (a raid of tag 0)
//!   with demands (`CH_REVOLT`). Meeting them (dues and demesne back to custom, normal taxes, commutation, a tenth freed) ends it without blood; refused,
//!   it is fought out: the rebels who fall are villagers who die, and a crushed revolt halves the grievances.
use super::*;

/// Villeins per mille of the people at the start.
pub const VILLEIN_START: u16 = 700;
pub const DEMESNE_MAX: u8 = 3;
/// Per step of demesne (25%), at a village of villeins only: pace of farms and workshops +%, rent -%, happiness -.
pub const DEMESNE_PACE: i32 = 8;
pub const DEMESNE_RENT: i32 = 8;
pub const DEMESNE_HAPPY: i32 = 2;
/// The dues (bits of `dues`).
pub const DUE_MERCHET: u8 = 1;
pub const DUE_HERIOT: u8 = 2;
pub const DUE_MILL: u8 = 4;
pub const DUE_OVEN: u8 = 8;
pub const DUES_ALL: u8 = 15;
/// Happiness each due costs (merchet, heriot, mill, oven), at a village of villeins only.
pub const DUE_HAPPY: [i32; 4] = [2, 3, 2, 2];
/// Hundredths of a coin: merchet a birth, heriot a death (times the villein share); mill and oven fees a villein a day for each staffed mill or bakery.
pub const MERCHET: u64 = 500;
pub const HERIOT: u64 = 800;
pub const MILL_FEE: u64 = 35;
pub const OVEN_FEE: u64 = 35;
/// The day the custom of the manor is fixed.
pub const CUSTOM_DAY: u64 = 10;
pub const ABOVE_CUSTOM_HAPPY: i32 = 3;
pub const RESENT_DAYS: u64 = 5;
pub const GRIEVANCE_HAPPY: i32 = 2;
pub const GRIEVANCE_HAPPY_MAX: i32 = 24;
pub const GRIEVANCE_FADE_DAYS: u64 = 10;
pub const GRIEVANCES_MAX: u8 = 30;
pub const GOOD_LORD_HAPPY: i32 = 3;
pub const GOOD_LORD_DAYS: u64 = 20;
/// Boon-work: days, happiness while it lasts (times the villein share), boons a year that are custom.
pub const BOON_DAYS: u64 = 3;
pub const BOON_HAPPY: i32 = 8;
pub const BOON_CUSTOM: u8 = 1;
/// The manor court: people per coin of fines.
pub const COURT_FINE_HEADS: u32 = 4;
pub const COURT_DAY: u64 = 3;
/// Manumission: villeins freed (per mille of the people) and what each pays.
pub const MANUMIT_PM: u16 = 100;
pub const MANUMIT_PRICE: i32 = 12;
/// Flight on grievances.
pub const FLIGHT_GRIEVANCES: u8 = 8;
pub const FLIGHT_HAPPY: u32 = 60;
/// After the plague: free tenants' wages (one coin a day for this many of them) when granted; the statute's grievances and happiness.
pub const WAGE_HEADS: u32 = 5;
pub const STATUTE_GRIEVANCES: u8 = 3;
pub const STATUTE_HAPPY: i32 = 4;
/// The peasants' revolt.
pub const REVOLT_GRIEVANCES: u8 = 8;
pub const REVOLT_MIN_POP: u32 = 15;
pub const REBEL_HP_PCT: f32 = 50.0;
/// The demands of a revolt (bits).
pub const DEMAND_CUSTOM: u8 = 1;
pub const DEMAND_TAXES: u8 = 2;
pub const DEMAND_COMMUTE: u8 = 4;
pub const DEMAND_FREEDOM: u8 = 8;
/// Most towns a village keeps account of (runaways sent, taken in, given back, got back).
pub const MAX_TOWNS: usize = 32;
pub const MAX_FUGITIVES: u32 = 10_000;
/// A town that keeps our runaways is resented this much, this long (in its own world).
pub const HARBOUR_OPINION: i32 = -15;
pub const HARBOUR_DAYS: u64 = 60;
/// What a manor event says (EV_MANOR's `a`).
pub const M_CUSTOM: i32 = 1;        // the custom of the manor is fixed: b = demesne * 16 + dues
pub const M_FLED: i32 = 2;          // a villein ran away: b = runaways waiting
pub const M_COURT: i32 = 3;         // the manor court sat: b = fines
pub const M_MANUMIT: i32 = 4;       // villeins freed: b = how many
pub const M_GRIEVANCE: i32 = 5;     // a grievance: b = grievances now
pub const M_BOON: i32 = 6;          // boon-work: b = 1 called, 0 over
pub const M_LABOUR: i32 = 7;        // after the plague, labour is scarce: villeins ask for commutation
pub const M_COMMUTED: i32 = 8;      // commutation granted
pub const M_STATUTE: i32 = 9;       // a Statute of Labourers
pub const M_REVOLT: i32 = 10;       // a peasants' revolt: b = rebels
pub const M_REVOLT_MET: i32 = 11;   // demands met, the rebels go home
pub const M_REVOLT_CRUSHED: i32 = 12; // b = rebels who fell
pub const M_REVOLT_WON: i32 = 13;   // the rebels plundered the stores
pub const M_HARBOURED: i32 = 14;    // runaways from another village came to our town: b = how many
pub const M_GOT_BACK: i32 = 15;     // our runaways were sent back: b = how many
pub const M_GAVE_BACK: i32 = 16;    // we sent runaways back: b = how many
pub const M_KEPT: i32 = 17;         // we kept runaways another lord demanded: b = how many
pub const M_GOOD_LORD: i32 = 18;    // the burden lowered below custom: remembered
pub const M_IGNORED: i32 = 19;      // the labourers' petition ignored

/// A peasants' revolt under way: when it began, how many rose, what they demand (`DEMAND_*`).
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, serde::Serialize, serde::Deserialize)]
pub struct Revolt { pub since: u64, pub rebels: u32, pub demands: u8 }

/// The manor (hashed in the core part, snapshot layout M).
#[derive(Clone, PartialEq, Debug, serde::Serialize, serde::Deserialize)]
pub struct Manor {
    pub villein_pm: u16,
    pub demesne: u8,
    pub dues: u8,
    pub custom: Option<(u8, u8)>,   // demesne and dues fixed as custom (None before CUSTOM_DAY)
    pub lowest: u8,                 // the lowest burden since the custom was fixed (a good lord is remembered for a new low)
    pub boons: u8, pub boon_year: u32, pub boon_until: u64,
    pub grievances: u8, pub fade_at: u64, pub resent_at: u64,
    pub good_until: u64,
    pub acc: u64,                   // dues owed to the chest, hundredths of a coin
    pub fines: i32,                 // the last court's fines
    pub courts: u32,
    pub manumit_day: u64,           // the day of the last manumission (0 none)
    pub runaways: u32,              // villeins who ran and have not been placed in a town
    pub fled: Vec<(i32, u32)>,      // runaways that went to each town (tag, all of them so far)
    pub got_back: Vec<(i32, u32)>,  // ...and came back from it
    pub harboured: Vec<(i32, u32)>, // runaways from each village that our town took in
    pub gave_back: Vec<(i32, u32)>, // ...and that we sent back
    pub plague_seen: u64,           // the outbreak (its start) whose aftermath has been dealt with
    pub labour_until: u64,          // the season of scarce labour after a plague
    pub labour: u8,                 // 0 none, 1 asked (the decision waits), 2 granted, 3 statute, 4 ignored
    pub commuted: bool,
    pub revolt: Option<Revolt>,
    pub revolts: u32,
}

impl Default for Manor {
    fn default() -> Self {
        Manor { villein_pm: VILLEIN_START, demesne: 0, dues: 0, custom: None, lowest: 0, boons: 0, boon_year: 0, boon_until: 0, grievances: 0, fade_at: 0, resent_at: 0, good_until: 0,
            acc: 0, fines: 0, courts: 0, manumit_day: 0, runaways: 0, fled: vec![], got_back: vec![], harboured: vec![], gave_back: vec![], plague_seen: 0, labour_until: 0, labour: 0,
            commuted: false, revolt: None, revolts: 0 }
    }
}

fn add_to(list: &mut Vec<(i32, u32)>, tag: i32, n: u32) -> bool {
    if let Some(e) = list.iter_mut().find(|e| e.0 == tag) { e.1 = e.1.saturating_add(n).min(MAX_FUGITIVES); return true; }
    if list.len() >= MAX_TOWNS { return false; }
    list.push((tag, n.min(MAX_FUGITIVES))); true
}
fn count_of(list: &[(i32, u32)], tag: i32) -> u32 { list.iter().find(|e| e.0 == tag).map_or(0, |e| e.1) }
/// How many dues a mask holds.
fn n_dues(d: u8) -> u8 { (d & DUES_ALL).count_ones() as u8 }

impl Manor {
    pub fn valid(&self) -> bool {
        let towns = |l: &Vec<(i32, u32)>| l.len() <= MAX_TOWNS && l.iter().all(|e| e.0 != 0 && e.1 <= MAX_FUGITIVES);
        self.villein_pm <= 1000 && self.demesne <= DEMESNE_MAX && self.dues <= DUES_ALL && self.custom.is_none_or(|(d, u)| d <= DEMESNE_MAX && u <= DUES_ALL)
            && self.lowest <= DEMESNE_MAX + 4 && self.grievances <= GRIEVANCES_MAX && self.labour <= 4 && self.runaways <= MAX_FUGITIVES && self.acc <= 100_000_000
            && towns(&self.fled) && towns(&self.got_back) && towns(&self.harboured) && towns(&self.gave_back)
            && self.got_back.iter().all(|e| e.1 <= count_of(&self.fled, e.0)) && self.gave_back.iter().all(|e| e.1 <= count_of(&self.harboured, e.0))
            && self.revolt.is_none_or(|r| r.rebels <= 10_000 && r.demands <= 15) && (-1_000_000..=1_000_000).contains(&self.fines)
    }
    pub fn mix(&self, mix: &mut dyn FnMut(u64)) {
        mix(0x4d414e4f52); mix(self.villein_pm as u64); mix(self.demesne as u64); mix(self.dues as u64); mix(self.custom.map_or(999, |(d, u)| d as u64 * 16 + u as u64)); mix(self.lowest as u64);
        mix(self.boons as u64); mix(self.boon_year as u64); mix(self.boon_until); mix(self.grievances as u64); mix(self.fade_at); mix(self.resent_at); mix(self.good_until);
        mix(self.acc); mix(self.fines as i64 as u64); mix(self.courts as u64); mix(self.manumit_day); mix(self.runaways as u64);
        for l in [&self.fled, &self.got_back, &self.harboured, &self.gave_back] { mix(l.len() as u64); for e in l { mix(e.0 as i64 as u64); mix(e.1 as u64); } }
        mix(self.plague_seen); mix(self.labour_until); mix(self.labour as u64); mix(self.commuted as u64);
        match self.revolt { Some(r) => { mix(1); mix(r.since); mix(r.rebels as u64); mix(r.demands as u64); } None => mix(0) }
        mix(self.revolts as u64);
    }
    /// The burden on the villeins: demesne steps and dues levied.
    pub fn burden(&self) -> u8 { self.demesne + n_dues(self.dues) }
    /// Steps of the burden above custom (none before the custom is fixed).
    pub fn above_custom(&self) -> u8 {
        let Some((d, u)) = self.custom else { return 0 };
        self.demesne.saturating_sub(d) + n_dues(self.dues & !u)
    }
}

pub fn is_manor_choice(kind: u8) -> bool { matches!(kind, CH_COMMUTATION | CH_REVOLT) }

impl World {
    /// Villeins in the village now (the share of the people, rounded).
    pub(crate) fn villeins(&self) -> u32 { ((self.population as u64 * self.manor.villein_pm as u64 + 500) / 1000) as u32 }
    /// Set the villein share so that `v` of `pop` people are villeins.
    fn set_villeins(&mut self, v: u32, pop: u32) { if pop > 0 { self.manor.villein_pm = ((v.min(pop) as u64 * 1000 + pop as u64 / 2) / pop as u64).min(1000) as u16; } }
    fn has_court(&self) -> bool { self.buildings.iter().any(|b| b.kind == COURTHOUSE && b.hp > 0.0) }
    fn boon_on(&self) -> bool { self.tick < self.manor.boon_until }
    /// Plague now, or the season of scarce labour after one.
    pub(crate) fn plague_or_scarcity(&self) -> bool { (self.plague_end > self.tick && self.plague_start <= self.tick && self.plague_start > 0) || self.tick < self.manor.labour_until }

    /// What the manor adds to happiness (part of `realm_happy`).
    pub(crate) fn manor_happy(&self) -> i32 {
        let m = &self.manor; let v = m.villein_pm as i32; let now = self.tick;
        let mut tenths = 0i32;   // (happiness worked out in tenths, so the villein share counts before it is rounded)
        tenths -= DEMESNE_HAPPY * m.demesne as i32 * v / 100;
        for (i, &h) in DUE_HAPPY.iter().enumerate() { if m.dues & (1 << i) != 0 { tenths -= h * v / 100; } }
        if self.boon_on() { tenths -= BOON_HAPPY * v / 100; }
        let mut h = tenths / 10;
        h -= ABOVE_CUSTOM_HAPPY * m.above_custom() as i32;
        h -= (GRIEVANCE_HAPPY * m.grievances as i32).min(GRIEVANCE_HAPPY_MAX);
        if now < m.good_until { h += GOOD_LORD_HAPPY; }
        if m.labour == 3 && now < m.labour_until { h -= STATUTE_HAPPY; }
        h
    }
    /// The manor's part of a workplace's pace, in percent over 100 (0: none): the demesne's week-work, boon-work at the harvest, free tenants' diligence.
    pub(crate) fn manor_pace(&self, kind: u8) -> i32 {
        let m = &self.manor; let d = &DEFS[kind as usize];
        let mut p = 0;
        if matches!(d.cat, 1 | 3) && d.cycle > 0 && m.demesne > 0 { let x = DEMESNE_PACE * m.demesne as i32 * m.villein_pm as i32 / 1000; p += if m.commuted { x / 2 } else { x }; }
        if m.villein_pm < VILLEIN_START { p += (VILLEIN_START - m.villein_pm) as i32 / 100; }   // (a tenth of the share freed since the start)
        p
    }
    /// Boon-work doubles the farms' pace.
    pub(crate) fn manor_boon_x(&self, kind: u8) -> u32 { if kind == FARM && self.boon_on() { 2 } else { 1 } }
    /// The tenants' rent (the tax), percent of the usual: the demesne pays none.
    pub(crate) fn manor_rent_pct(&self) -> i64 {
        let m = &self.manor; if m.demesne == 0 { return 100; }
        let x = DEMESNE_RENT * m.demesne as i32 * m.villein_pm as i32 / 1000;
        100 - if m.commuted { x / 2 } else { x } as i64
    }
    /// Births and deaths pay merchet and heriot into the dues owed.
    pub(crate) fn manor_birth(&mut self, n: u32) { if self.manor.dues & DUE_MERCHET != 0 { self.manor.acc = (self.manor.acc + n as u64 * MERCHET * self.manor.villein_pm as u64 / 1000).min(100_000_000); } }
    pub(crate) fn manor_death(&mut self, n: u32) { if self.manor.dues & DUE_HERIOT != 0 { self.manor.acc = (self.manor.acc + n as u64 * HERIOT * self.manor.villein_pm as u64 / 1000).min(100_000_000); } }
    /// The mill and oven fees of a day, in hundredths of a coin.
    fn tolls(&self) -> u64 {
        let staffed = |k: u8| self.buildings.iter().filter(|b| b.kind == k && b.staff > 0).count() as u64;
        let v = self.villeins() as u64; let m = &self.manor;
        (if m.dues & DUE_MILL != 0 { staffed(WATERWHEEL) * v * MILL_FEE } else { 0 }) + (if m.dues & DUE_OVEN != 0 { staffed(BAKERY) * v * OVEN_FEE } else { 0 })
    }
    fn grieve(&mut self, n: u8) {
        if n == 0 { return; }
        let m = &mut self.manor;
        if m.grievances == 0 { m.fade_at = self.tick + GRIEVANCE_FADE_DAYS * DAY; }   // (the slow fading starts with the first; a new one does not put it off)
        m.grievances = m.grievances.saturating_add(n).min(GRIEVANCES_MAX);
        let g = m.grievances as i32; self.push_event(EV_MANOR, M_GRIEVANCE, g);
    }
    /// After the burden changed: a raise above custom is a grievance (and starts the resentment's clock), a new low below custom is a good lord.
    fn burden_changed(&mut self, above_before: u8) {
        let above = self.manor.above_custom();
        if above > above_before { self.grieve(above - above_before); if above_before == 0 { self.manor.resent_at = self.tick + RESENT_DAYS * DAY; } }
        if let Some(_) = self.manor.custom {
            let b = self.manor.burden();
            if b < self.manor.lowest { self.manor.lowest = b; self.manor.good_until = self.tick + GOOD_LORD_DAYS * DAY; self.push_event(EV_MANOR, M_GOOD_LORD, b as i32); }
        }
    }

    /// The manor's decrees (`realm_act` 6..9). 0 done, -1 no such value, -3 no Courthouse, -4 not now, -5 nobody to free.
    pub(crate) fn manor_act(&mut self, action: u8, value: i32) -> i32 {
        let before = self.manor.above_custom();
        match action {
            6 => { if !(0..=DEMESNE_MAX as i32).contains(&value) { return -1; } self.manor.demesne = value as u8; }
            7 => { if !(0..=DUES_ALL as i32).contains(&value) { return -1; } self.manor.dues = value as u8; }
            8 => {   // boon-work at the harvest
                if value != 1 { return -1; }
                if !matches!(self.season(), 1 | 2) || self.boon_on() { return -4; }
                let year = self.year(); if self.manor.boon_year != year { self.manor.boon_year = year; self.manor.boons = 0; }
                self.manor.boons = self.manor.boons.saturating_add(1);
                self.manor.boon_until = self.tick + BOON_DAYS * DAY;
                self.push_event(EV_MANOR, M_BOON, 1);
                if self.manor.custom.is_some() && self.manor.boons > BOON_CUSTOM { self.grieve(1); }   // (a second boon in a year is more than custom allows)
                return 0;
            }
            9 => {   // manumission at the manor court
                if value != 0 { return -1; }
                if !self.has_court() { return -3; }
                let day = self.tick / DAY; if self.manor.manumit_day > 0 && day < self.manor.manumit_day + 7 { return -4; }
                let (pop, v) = (self.population, self.villeins());
                let n = ((pop as u64 * MANUMIT_PM as u64 + 500) / 1000).max(1).min(v as u64) as u32;
                if n == 0 { return -5; }
                self.set_villeins(v - n, pop); self.manor.manumit_day = day.max(1);
                let cap = self.storage_cap(); self.gain(ledger::EX_TAX, GD, n as i32 * MANUMIT_PRICE, cap);
                self.push_event(EV_MANOR, M_MANUMIT, n as i32);
                return 0;
            }
            _ => return -1,
        }
        self.burden_changed(before);
        0
    }

    /// One villager leaves for unhappiness (today's one-a-day): a villein first, who runs to a town. True when it was a villein.
    pub(crate) fn manor_flight(&mut self) -> bool {
        let (pop, v) = (self.population, self.villeins());
        if v == 0 || pop == 0 { self.leave(1); return false; }
        self.leave(1); self.set_villeins(v - 1, pop - 1);
        self.manor.runaways = (self.manor.runaways + 1).min(MAX_FUGITIVES);
        let r = self.manor.runaways as i32; self.push_event(EV_MANOR, M_FLED, r);
        true
    }

    /// Once a day (from `realm_step`, after the day's leaving): custom, grievances, dues, the court, the labourers after a plague, a revolt.
    pub(crate) fn manor_day(&mut self, hap: u32) {
        let now = self.tick; let day = now / DAY;
        if self.manor.custom.is_none() && day >= CUSTOM_DAY {
            self.manor.custom = Some((self.manor.demesne, self.manor.dues)); self.manor.lowest = self.manor.burden();
            let b = self.manor.demesne as i32 * 16 + self.manor.dues as i32; self.push_event(EV_MANOR, M_CUSTOM, b);
        }
        // grievances build while the burden stands above custom, and fade slowly
        if self.manor.grievances > 0 && now >= self.manor.fade_at { self.manor.grievances -= 1; self.manor.fade_at = now + GRIEVANCE_FADE_DAYS * DAY; }
        let above = self.manor.above_custom();
        if above > 0 && now >= self.manor.resent_at { self.manor.resent_at = now + RESENT_DAYS * DAY; self.grieve(above); }
        // flight on grievances (on top of the unhappy one-a-day of `realm_step`)
        if self.manor.grievances >= FLIGHT_GRIEVANCES && hap < FLIGHT_HAPPY && day % 2 == 0 && self.population > 5 && self.villeins() > 0 && day > realm::SETTLING_DAYS { self.manor_flight(); }
        // the dues of the day reach the chest
        self.manor.acc = (self.manor.acc + self.tolls()).min(100_000_000);
        let coins = (self.manor.acc / 100) as i32;
        if coins > 0 { self.manor.acc -= coins as u64 * 100; let cap = self.storage_cap(); self.gain(ledger::EX_TAX, GD, coins, cap); }
        // the free tenants' wages granted after a plague
        if self.manor.labour == 2 && now < self.manor.labour_until {
            let free = self.population.saturating_sub(self.villeins());
            let wage = (free / WAGE_HEADS) as i32; self.stock[GD as usize] = (self.stock[GD as usize] - wage).max(0);
        }
        // the manor court
        if day % 7 == COURT_DAY && self.has_court() {
            let fines = (self.population / COURT_FINE_HEADS) as i32;
            if fines > 0 { let cap = self.storage_cap(); self.gain(ledger::EX_TAX, GD, fines, cap); }
            if self.manor.grievances > 0 { self.manor.grievances -= 1; }
            self.manor.fines = fines; self.manor.courts += 1; self.push_event(EV_MANOR, M_COURT, fines);
        }
        // after the plague: labour is scarce for a season, and the labourers ask
        if self.plague_start > self.manor.plague_seen && self.plague_end > 0 && self.plague_end <= now {
            self.manor.plague_seen = self.plague_start; self.manor.labour_until = now + SEASON_DAYS * DAY; self.manor.labour = 1;
            self.push_event(EV_MANOR, M_LABOUR, 0);
        }
        if self.manor.labour == 1 {
            if now >= self.manor.labour_until { self.manor.labour = 4; }
            else if self.choice.is_none() || self.choice.is_some_and(|c| crown::is_crown_choice(c.0)) { self.offer(CH_COMMUTATION); }
        }
        // the peasants' revolt
        if self.manor.revolt.is_none() && self.battle.is_none() && self.manor.grievances >= REVOLT_GRIEVANCES && self.realm.tax == realm::TAX_HIGH
            && self.plague_or_scarcity() && self.population >= REVOLT_MIN_POP && !matches!(self.choice, Some((k, _)) if !crown::is_crown_choice(k)) {
            self.start_revolt();
        }
    }

    /// The demands of a revolt now.
    fn revolt_demands(&self) -> u8 {
        let mut d = DEMAND_CUSTOM | DEMAND_TAXES;
        if !self.manor.commuted { d |= DEMAND_COMMUTE; }
        if self.manor.villein_pm > 300 { d |= DEMAND_FREEDOM; }
        d
    }
    /// A band of weak rebels rises inside the village, with demands.
    pub(crate) fn start_revolt(&mut self) -> bool {
        if self.battle.is_some() || self.buildings.is_empty() { return false; }
        let rebels = (self.villeins() / 5).max(4).min(self.population / 2).max(1);
        let angle = (terrain::h01(self.seed ^ 0x5E7015, (self.tick / DAY) as i32, self.ox) * 6.28) as f32;
        let mut force = [0u32; NK]; force[0] = rebels;
        if !self.begin_battle(force, angle, 0) { return false; }
        let (hx, hy) = (self.buildings[0].x, self.buildings[0].y);
        if let Some(b) = self.battle.as_mut() {
            // they rise inside the village: in a ring round the hall, out of the houses, not out in the country
            let mut k = 0u32;
            for u in b.units.iter_mut().filter(|u| u.side == 1) {
                let a = angle + (k as f32 - rebels as f32 / 2.0) * 0.12; let r = 26.0 + (k % 3) as f32 * 2.0;
                u.x = hx + a.cos() * r; u.y = hy + a.sin() * r; u.hp *= REBEL_HP_PCT / 100.0; u.maxhp = u.hp; k += 1;
            }
        }
        let demands = self.revolt_demands();
        self.manor.revolt = Some(Revolt { since: self.tick, rebels, demands }); self.manor.revolts += 1;
        self.push_event(EV_MANOR, M_REVOLT, rebels as i32);
        self.offer(CH_REVOLT);
        true
    }
    /// Meet the rebels' demands: the burden back to custom, normal taxes, commutation, a tenth freed; the rebels go home.
    fn meet_demands(&mut self) {
        let Some(r) = self.manor.revolt else { return };
        if r.demands & DEMAND_CUSTOM != 0 { if let Some((d, u)) = self.manor.custom { self.manor.demesne = self.manor.demesne.min(d); self.manor.dues &= u; } }
        if r.demands & DEMAND_TAXES != 0 && self.realm.tax == realm::TAX_HIGH { self.realm.tax = 0; }
        if r.demands & DEMAND_COMMUTE != 0 { self.manor.commuted = true; }
        if r.demands & DEMAND_FREEDOM != 0 { let (pop, v) = (self.population, self.villeins()); let n = ((pop as u64 * MANUMIT_PM as u64 + 500) / 1000).min(v as u64) as u32; self.set_villeins(v - n, pop); }
        self.manor.grievances = 0;
        if let Some(b) = self.battle.as_mut() { b.bought = true; b.bought_t = 0.0; }
        self.push_event(EV_MANOR, M_REVOLT_MET, r.demands as i32);
    }
    /// A battle ended: if it was a revolt, it is over (from `finish_battle`).
    pub(crate) fn manor_battle_over(&mut self, bought: bool, rebels_dead: u32, plundered: bool) {
        let Some(_) = self.manor.revolt.take() else { return };
        if matches!(self.choice, Some((CH_REVOLT, _))) { self.choice = None; }
        if bought { return; }
        if rebels_dead > 0 { self.kill(rebels_dead.min(self.population.saturating_sub(1)), DIED_WAR, 3); }
        if plundered { self.push_event(EV_MANOR, M_REVOLT_WON, 0); }
        else { self.manor.grievances /= 2; self.push_event(EV_MANOR, M_REVOLT_CRUSHED, rebels_dead as i32); }
    }

    pub(crate) fn manor_choice_options(kind: u8) -> u32 { match kind { CH_COMMUTATION => 3, CH_REVOLT => 2, _ => 0 } }
    /// The manor's decisions: after the plague 0 grant commutation and wages, 1 a Statute of Labourers, 2 ignore them; a revolt 0 meet the demands, 1 refuse.
    pub(crate) fn manor_choose(&mut self, kind: u8, opt: u8) -> i32 {
        match (kind, opt) {
            (CH_COMMUTATION, 0) => { self.manor.commuted = true; self.manor.labour = 2; self.manor.good_until = self.manor.good_until.max(self.manor.labour_until); self.push_event(EV_MANOR, M_COMMUTED, 0); }
            (CH_COMMUTATION, 1) => { self.manor.labour = 3; self.grieve(STATUTE_GRIEVANCES); self.push_event(EV_MANOR, M_STATUTE, 0); }
            (CH_COMMUTATION, _) => { self.manor.labour = 4; self.grieve(1); self.push_event(EV_MANOR, M_IGNORED, 0); }
            (CH_REVOLT, 0) => { self.choice = None; self.meet_demands(); return 0; }
            (CH_REVOLT, _) => {}
            _ => return -1,
        }
        self.choice = None; self.push_event(EV_CHOSE, kind as i32, opt as i32); 0
    }
}

#[wasm_bindgen]
impl World {
    /// The manor for the interface: [0 villein share %, 1 villeins, 2 free tenants, 3 demesne steps (x25%), 4 dues mask, 5 custom fixed (1/0), 6 custom demesne,
    /// 7 custom dues, 8 days until the custom is fixed, 9 steps above custom, 10 grievances, 11 good lord days left, 12 boon days left, 13 boons this year,
    /// 14 courthouse (1/0), 15 days to the next court, 16 last fines, 17 manumission days to wait (0 now), 18 villeins it would free, 19 price each,
    /// 20 runaways waiting for a town, 21 runaways in towns, 22 got back, 23 harboured here, 24 labour (0 none, 1 asked, 2 granted, 3 statute, 4 ignored),
    /// 25 labour season days left, 26 commuted (1/0), 27 revolt (1/0), 28 rebels, 29 demands mask, 30 happiness from the manor, 31 pace bonus % (farms),
    /// 32 rent %, 33 dues a day (estimate, coins), 34 revolts so far, 35 grievance at which a revolt can start, 36 days to the next grievance fading].
    pub fn manor_flat(&self) -> Vec<i32> {
        let m = &self.manor; let now = self.tick; let day = now / DAY;
        let days = |t: u64| (t.saturating_sub(now)).div_ceil(DAY) as i32;
        let (c_d, c_u) = m.custom.unwrap_or((0, 0));
        let wait = if m.manumit_day == 0 { 0 } else { (m.manumit_day + 7).saturating_sub(day) as i32 };
        let free_n = ((self.population as u64 * MANUMIT_PM as u64 + 500) / 1000).max(1).min(self.villeins() as u64) as i32;
        let next_court = ((COURT_DAY + 7 - day % 7) % 7) as i32;
        let est = (self.tolls() / 100) as i32 + if m.dues & DUE_MERCHET != 0 { 1 } else { 0 } + if m.dues & DUE_HERIOT != 0 { 1 } else { 0 };
        let tot = |l: &Vec<(i32, u32)>| l.iter().map(|e| e.1).sum::<u32>() as i32;
        let r = m.revolt.unwrap_or_default();
        vec![(m.villein_pm as i32 + 5) / 10, self.villeins() as i32, self.population as i32 - self.villeins() as i32, m.demesne as i32, m.dues as i32, m.custom.is_some() as i32, c_d as i32,
            c_u as i32, CUSTOM_DAY.saturating_sub(day) as i32, m.above_custom() as i32, m.grievances as i32, days(m.good_until), days(m.boon_until), if m.boon_year == self.year() { m.boons as i32 } else { 0 },
            self.has_court() as i32, next_court, m.fines, wait, free_n, MANUMIT_PRICE, m.runaways as i32, tot(&m.fled), tot(&m.got_back), tot(&m.harboured), m.labour as i32,
            days(m.labour_until), m.commuted as i32, m.revolt.is_some() as i32, r.rebels as i32, r.demands as i32, self.manor_happy(), self.manor_pace(FARM), self.manor_rent_pct() as i32, est,
            m.revolts as i32, REVOLT_GRIEVANCES as i32, if m.grievances > 0 { days(m.fade_at) } else { 0 }]
    }
    /// The towns our runaways went to: [tag, ran there, came back] each.
    pub fn manor_towns_flat(&self) -> Vec<i32> { self.manor.fled.iter().flat_map(|e| [e.0, e.1 as i32, count_of(&self.manor.got_back, e.0) as i32]).collect() }
    /// Runaways of ours in this town that we have not had back (read off our own copy).
    pub fn manor_fled_to(&self, town: i32) -> u32 { count_of(&self.manor.fled, town).saturating_sub(count_of(&self.manor.got_back, town)) }
    /// Runaways from `from` this town took in, and gave back (read by the source's page off its copy of the town).
    pub fn manor_harboured(&self, from: i32) -> u32 { count_of(&self.manor.harboured, from) }
    pub fn manor_gave_back(&self, to: i32) -> u32 { count_of(&self.manor.gave_back, to) }
    /// All runaways sent to a town so far (read by the town's page off its copy of the source village, to check what it may take in).
    pub fn manor_sent_to(&self, town: i32) -> u32 { count_of(&self.manor.fled, town) }
    /// Runaways waiting for a town.
    pub fn manor_runaways(&self) -> u32 { self.manor.runaways }

    /// `manor` op kind 1: our runaways went to the chartered town `town` (the page picks it: the nearest village with a market charter). 0 done, -1 nonsense, -2 not so many waiting.
    pub fn manor_flee(&mut self, town: i32, n: u32) -> i32 {
        if town == 0 || n == 0 || n > MAX_FUGITIVES { return -1; }
        if n > self.manor.runaways { return -2; }
        if !add_to(&mut self.manor.fled, town, n) { return -1; }
        self.manor.runaways -= n; 0
    }
    /// `manor` op kind 2: our town takes in `n` runaways from village `from` as newcomers (free in our town). The page checks first, on its copy of `from`,
    /// that so many were sent here and not yet taken in. 0 done, -1 nonsense.
    pub fn manor_harbour(&mut self, from: i32, n: u32) -> i32 {
        if from == 0 || n == 0 || n > 1000 { return -1; }
        if !add_to(&mut self.manor.harboured, from, n) { return -1; }
        let (pop, v) = (self.population, self.villeins());
        self.arrive(n); self.set_villeins(v, pop + n);
        self.push_event(EV_MANOR, M_HARBOURED, n as i32); 0
    }
    /// `manor` op kind 3: our town sends `n` of the runaways from `to` back to their lord (the lord demanded them). 0 done, -1 nonsense, -2 we do not hold so many.
    pub fn manor_give_back(&mut self, to: i32, n: u32) -> i32 {
        if to == 0 || n == 0 || n > 1000 { return -1; }
        let held = count_of(&self.manor.harboured, to).saturating_sub(count_of(&self.manor.gave_back, to));
        if n > held { return -2; }
        if !add_to(&mut self.manor.gave_back, to, n) { return -1; }
        let n = n.min(self.population.saturating_sub(1));
        let (pop, v) = (self.population, self.villeins());
        self.leave(n); self.set_villeins(v.min(pop - n), pop - n);   // (they were free here: the share of villeins stays with those who stay)
        self.opinion_add(to, OP_OLD, 5);
        self.push_event(EV_MANOR, M_GAVE_BACK, n as i32); 0
    }
    /// `manor` op kind 5: our town keeps the runaways `from`'s lord demanded: he resents it. 0 done, -1 nonsense.
    pub fn manor_keep(&mut self, from: i32, n: u32) -> i32 {
        if from == 0 { return -1; }
        self.opinion_set(from, OP_HARBOURED, HARBOUR_OPINION, HARBOUR_DAYS);
        self.push_event(EV_MANOR, M_KEPT, n.min(1000) as i32); 0
    }
    /// What a computer town does with a demand for runaways (the rule): it gives them back while the demanding village stands well with it (relation 0 or more).
    pub fn manor_would_return(&self, from: i32) -> bool { self.relation(from) >= 0 }
    /// `manor` op kind 4: runaways of ours come back from `town` (it gave them back: the page checks on its copy of the town). They are villeins again.
    /// 0 done, -1 nonsense, -2 we never lost so many to that town.
    pub fn manor_got_back(&mut self, town: i32, n: u32) -> i32 {
        if town == 0 || n == 0 || n > 1000 { return -1; }
        if n > self.manor_fled_to(town) { return -2; }
        if !add_to(&mut self.manor.got_back, town, n) { return -1; }
        let (pop, v) = (self.population, self.villeins());
        self.arrive(n); self.set_villeins(v + n, pop + n);
        self.push_event(EV_MANOR, M_GOT_BACK, n as i32); 0
    }
}
