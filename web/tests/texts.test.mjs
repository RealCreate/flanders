// Interface texts that promised what the game does not do (audit A2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sanitizeCmd } from '../src/net/validate.ts';

test('the testing tools panel says other players never accept them (it said they were sent like any command)', () => {
  const ui = readFileSync(new URL('../src/ui/ui.ts', import.meta.url), 'utf8');
  const para = ui.slice(ui.indexOf('id="cheats"'), ui.indexOf('</p>', ui.indexOf('id="cheats"')));
  assert.doesNotMatch(para, /sent to other players like any other command/);
  assert.match(para, /other players never accept/i);
  for (const op of ['cheat', 'flatten', 'demo']) assert.equal(sanitizeCmd({ op, tick: 1, n: 0 }), null, `${op} is refused from the network`);
});
