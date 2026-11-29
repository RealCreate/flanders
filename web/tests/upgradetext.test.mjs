import test from 'node:test';
import assert from 'node:assert/strict';
import { upgradeRefusal } from '../src/upgradetext.ts';

const ERR = { [-6]: 'Not enough resources', [-14]: 'It is burning — put the fire out first', [-31]: 'This house wants more of the village' };
test('every refused upgrade says why (audit A1.10: -6 and -10 were silent)', () => {
  assert.equal(upgradeRefusal(-6, ERR), 'Not enough resources');
  assert.match(upgradeRefusal(-10, ERR), /best it can be/);
  assert.match(upgradeRefusal(-104, ERR), /battle/);
  assert.equal(upgradeRefusal(-14, ERR), ERR[-14]);
  assert.equal(upgradeRefusal(-31, ERR), ERR[-31]);
  assert.match(upgradeRefusal(-3, ERR), /room/);
  assert.equal(upgradeRefusal(-99, ERR), 'Cannot upgrade that.');
});
