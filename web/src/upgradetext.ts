// What the Upgrade button says when the core refuses (audit A1.10: -6 and -10 used to say nothing). No imports, so it runs under plain node (tests/upgradetext.test.mjs).

/** The message for an upgrade refused with `code` (`errors`: PLACE_ERRORS). */
export function upgradeRefusal(code: number, errors: Record<number, string>): string {
  if (code === -3) return 'Not enough room to grow: demolish the buildings in the way (hover Upgrade to see them).';
  if (code === -10) return 'This is already the best it can be.';
  if (code === -104) return 'Not during a battle: an upgrade is no repair.';
  return errors[code] ?? 'Cannot upgrade that.';
}
