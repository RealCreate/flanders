// The simulated network runs on virtual time, but signatures are real WebCrypto work done off the main thread. On a busy machine (CI runs the test files
// side by side) a signature can take longer than the few turns the clock used to wait, and the virtual clock then ran ahead of it: net.test failed on
// CI and passed at home. Here every signature and check takes 10 ms of real time, as on a loaded machine; the results must not change.
import test from 'node:test';
import assert from 'node:assert/strict';

const subtle = globalThis.crypto.subtle;
for (const m of ['sign', 'verify', 'importKey']) { const f = subtle[m].bind(subtle); subtle[m] = (...a) => f(...a).then(v => new Promise(r => setTimeout(() => r(v), 10))); }
const { Clock, Net, Player, everyoneHasEveryone } = await import('./netsim.mjs');

async function world(names) {
  const clock = new Clock(), net = new Net(clock, 7);
  const players = []; for (const n of names) players.push(await Player.make(n, net, clock));
  return { clock, net, players };
}

test('slow signatures: three players on a clean network still get everything, in order', async () => {
  const w = await world(['a', 'b', 'c']);
  await w.clock.advance(4000);
  for (let i = 0; i < 8; i++) { for (const p of w.players) await p.say(); await w.clock.advance(100); }
  await w.clock.advance(5000);
  assert.ok(await everyoneHasEveryone(w.players), 'everybody holds everybody\'s history after 5 s of virtual quiet');
  for (const p of w.players) assert.equal(p.outOfOrder, 0);
});

test('slow signatures: a history sent whole (a restart taken back) still replaces ours', async () => {
  const w = await world(['a', 'b']);
  const [a, b] = w.players;
  await w.clock.advance(4000);
  for (let i = 0; i < 5; i++) { await a.say(); await b.say(); await w.clock.advance(100); }
  await w.clock.advance(5000);
  const r = await a.id.sign({ op: 'restart', tick: 0, n: 0, e: 1 }); a.log.length = 0; a.log.push(r); a.n = 1; a.room.broadcastCmd(r);
  for (let i = 0; i < 3; i++) { await a.say({ e: 1 }); await w.clock.advance(100); }
  await w.clock.advance(8000);
  assert.deepEqual(b.ns(a), [0, 1, 2, 3], 'b follows a into the new life');
});
