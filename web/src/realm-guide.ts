import { DAY_TICKS } from './daycycle.ts';

export const REALM_LESSONS = {
  manor: { day: 1, title: 'The manor', where: 'Town Hall and Courthouse', text: 'Start with food and housing. In the Manor panel, see who works your land and what they owe. Raising dues above local custom can cause grievances.' },
  crown: { day: 2, title: 'The Crown', where: 'Town Hall', text: 'Check the Crown’s opinion, tribute and trade. Carts take time to reach the king. A licence to crenellate keeps major fortifications in his good graces.' },
  homage: { day: 3, title: 'Homage and kinship', where: 'Town Hall and Players', text: 'Offer homage to a lord or invite a vassal. A bond brings service and protection. Marriage creates kinship, and a herald of defiance can end a bond before war.' },
  fiefs: { day: 4, title: 'Fiefs and the Church', where: 'Cleared camps and Town Hall', text: 'Build a Manor House or Tower House at a cleared camp. Grant a manor to a knight for service. The bishop’s panel explains tithes, allegiance and the Sunday truce.' },
  siege: { day: 5, title: 'The royal siege', where: 'Town Hall, under the Crown', text: 'The royal city is ready to attack when you are. Prepare an army first. A Duke claiming the Crown in multiplayer also needs vassals and must defeat loyalist counterattacks.' },
} as const;

export type RealmChapter = keyof typeof REALM_LESSONS;

export const realmDay = (tick: number) => Math.floor(Math.max(0, tick) / DAY_TICKS) + 1;
export const realmAvailable = (chapter: RealmChapter, tick: number, all: boolean) => all || realmDay(tick) >= REALM_LESSONS[chapter].day;
export const realmUnlockText = (chapter: RealmChapter) => `${REALM_LESSONS[chapter].title} · opens on day ${REALM_LESSONS[chapter].day}.`;

/** Check new actions initiated by the player. Replies and existing obligations stay available. */
export function realmActionChapter(action: string): RealmChapter | undefined {
  const [op, kind] = action.split(':');
  switch (op) {
    case 'crown':
      return kind === 'attack' ? 'siege' : kind === 'tribute' || kind === 'turnback' ? undefined : 'crown';
    case 'homage':
      return [16, 17, 25].includes(Number(kind)) ? 'fiefs'
        : [3, 4, 6, 7, 13, 19, 29, 30, 31].includes(Number(kind)) ? undefined : 'homage';
    case 'arbitrate':
    case 'marriage':
    case 'defy':
      return 'homage';
    case 'bishop':
    case 'fief':
      return 'fiefs';
    case 'realm':
      return Number(kind) >= 6 ? 'manor' : undefined;
    case 'manor':
      return kind === 'reclaim' ? 'manor' : undefined;
    default:
      return undefined;
  }
}
