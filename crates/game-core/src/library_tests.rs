//! The library: the village's studies are made there (the armoury's too, since rules revision 4), and each of its own studies does what it says.
use super::*;
use crate::tactics::*;

fn put(w: &mut World, kind: u8, tier: u8, x: f32, y: f32) -> usize {
    let pad_h = w.base(x, y);
    w.buildings.push(Building { kind, tier, x, y, rot: 0, pad_h, progress: 0, status: 4, aux: -1, staff: 0, residents: 0, hp: battle::max_hp(kind, tier), burning: 0.0, garrison: 0, born: 0, opts: 0, fert: FERT_MAX, mode: 0, target: -1, beff: 100 });
    w.buildings.len() - 1
}
fn rich() -> World { let mut w = World::new(1337, 0, 0); w.stock = [2000; N_RES]; w.population = 60; w }
/// The id of a study in the table, by its bit.
fn id(bit: u16) -> u8 { bit.trailing_zeros() as u8 }

#[test]
fn the_librarys_studies_need_a_library_of_their_tier_and_their_prerequisites() {
    let mut w = rich();
    assert_eq!(DEFS[LIBRARY as usize].name, "Library");
    assert_eq!(w.military_research(id(CROP_ROTATION)), -35, "no library, no study");
    let l = put(&mut w, LIBRARY, 0, 30.0, 30.0);
    assert_eq!(w.military_research(id(MASONRY)), -35, "masonry wants a better library");
    let before = w.stock;
    assert_eq!(w.military_research(id(CROP_ROTATION)), 0);
    assert!(w.stock[GD as usize] < before[GD as usize], "studies are paid for");
    assert_eq!(w.military_research(id(CROP_ROTATION)), -1, "and made once");
    w.buildings[l].tier = 2;
    assert_eq!(w.military_research(id(YEW_LONGBOWS)), -3, "longbows want drill manuals first");
    assert_eq!(w.military_research(id(DRILL_MANUALS)), 0);
    assert_eq!(w.military_research(id(YEW_LONGBOWS)), 0);
    // the armoury's studies are made at the library too, a barracks or none
    assert_eq!(w.military_research(id(PADDED_ARMOR)), 0);
    w.buildings[l].tier = 0;
    assert_eq!(w.military_research(id(TEMPERED_BLADES)), -35, "tempered blades want a great library");
    let json = military_upgrades(); assert!(json.contains("Crop rotation") && !json.contains("\"at\":0"), "every study is the library's");
}

#[test]
fn each_study_does_what_it_says() {
    let mut w = rich();
    let cap = w.storage_cap(); w.military_tech |= COOPERAGE; assert_eq!(w.storage_cap(), cap * 6 / 5, "cooperage: a fifth more in store");
    let tax = w.tax_pct(); w.military_tech |= GUILDS; assert_eq!(w.tax_pct(), tax + 10, "guilds: 10% more tax");
    let train = w.train_pct(); w.military_tech |= DRILL_MANUALS; assert_eq!(w.train_pct(), train + 25, "drill manuals: 25% faster training");
    assert_eq!(w.unroaded_pace(), 50); w.military_tech |= WHEELBARROWS; assert_eq!(w.unroaded_pace(), 75, "wheelbarrows: three quarters without a road");
    let wall = put(&mut w, WALL, 2, 40.0, -40.0);
    assert_eq!(w.blow_taken(&w.buildings[wall]), 1.0); w.military_tech |= MASONRY;
    assert_eq!(w.blow_taken(&w.buildings[wall]), battle::MASONRY_TAKES, "masonry: stone takes less");
    let house = put(&mut w, HOUSE, 0, -40.0, 40.0); assert_eq!(w.blow_taken(&w.buildings[house]), 1.0, "(not a house)");
}

#[test]
fn crop_rotation_wears_the_soil_more_slowly() {
    let wear = |rotation: bool| {
        let mut w = rich(); w.population = 200;
        if rotation { w.military_tech |= CROP_ROTATION; }
        let f = put(&mut w, FARM, 0, 34.0, -30.0); w.buildings[f].target = 2;
        for _ in 0..240 { w.stock[GR as usize] = 300; w.step(); }
        FERT_MAX - w.buildings[f].fert
    };
    let (plain, rotated) = (wear(false), wear(true));
    assert!(plain > 0 && rotated < plain, "rotated fields wear less ({rotated} against {plain})");
}

#[test]
fn an_attacker_carries_its_armour_and_longbows_but_not_its_villages_books() {
    assert_eq!(EQUIP_MASK & GUILDS, 0);
    assert_eq!(EQUIP_MASK & MASONRY, 0);
    assert_ne!(EQUIP_MASK & YEW_LONGBOWS, 0);
    assert_ne!(EQUIP_MASK & PADDED_ARMOR, 0);
}
