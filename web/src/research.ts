// The village's studies, all made at the Library (the armoury's were made at the barracks before rules revision 4). One list comes from the core (`military_upgrades`), and
// this works out what the interface shows for each: done, ready, or what it still needs. No imports: tests load it under plain node.

export interface Study { id: number; name: string; desc: string; tier: number; prereq: number; cost: [number, number][]; at?: number }
/** Where a study is made (tactics.rs `AT_*`). */
export const AT_BARRACKS = 0, AT_LIBRARY = 1;
export interface StudyState { tech: number; barracks: number; library: number; stocks: ArrayLike<number> }
/** Tier names of the two buildings, for "needs ..." (data.ts TIER_NAMES 19 and 51). */
const PLACE_TIERS: Record<number, string[]> = {
  [AT_BARRACKS]: ['Drill Yard', 'Garrison', 'Barracks', 'Fortress'],
  [AT_LIBRARY]: ['Scriptorium', 'Library', 'Great Library', 'University'],
};

/** What a study's button says and whether it can be pressed: '' when it can be made now. */
export function studyLock(s: Study, st: StudyState, all: readonly Study[]): { done: boolean; lock: string } {
  if ((st.tech & (1 << s.id)) !== 0) return { done: true, lock: '' };
  const at = s.at ?? AT_BARRACKS, have = at === AT_LIBRARY ? st.library : st.barracks, names = PLACE_TIERS[at];
  if (have < 0) return { done: false, lock: `Needs a ${at === AT_LIBRARY ? 'Library' : 'Barracks'}` };
  if (have < s.tier) return { done: false, lock: `Needs a ${names[Math.min(3, s.tier)]}` };
  if ((st.tech & s.prereq) !== s.prereq) {
    const missing = all.filter(o => (s.prereq & (1 << o.id)) !== 0 && (st.tech & (1 << o.id)) === 0).map(o => o.name);
    return { done: false, lock: `Study ${missing.join(' and ')} first` };
  }
  if (s.cost.some(([r, n]) => (st.stocks[r] ?? 0) < n)) return { done: false, lock: 'Not enough supplies' };
  return { done: false, lock: '' };
}

/** The library's own studies come in two kinds: the village's (farming, building, trade) and the army's (training, weapons). */
export const ARMY_STUDIES = new Set(['Drill manuals', 'Yew longbows', 'Ballistics']);
