// Home-screen app details (audit B7, B8): the manifest has an id, iOS has a launch image for each screen, a long press opens no callout,
// and the full-screen button is hidden where the browser has no full screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');

test('the manifest names the app with an id', () => { assert.equal(JSON.parse(read('../public/manifest.webmanifest')).id, './'); });

test('every apple-touch-startup-image exists and is the size its media query says', () => {
  const html = read('../index.html'), links = [...html.matchAll(/rel="apple-touch-startup-image" media="\(device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)\) and \(orientation: (\w+)\)" href="\/([^"]+)"/g)];
  assert.ok(links.length >= 8, `${links.length} launch images`);
  for (const [, w, h, r, o, href] of links) {
    const f = new URL(`../public/${href}`, import.meta.url); assert.ok(existsSync(f), href);
    const b = readFileSync(f), pw = b.readUInt32BE(16), ph = b.readUInt32BE(20);   // PNG IHDR
    const [ew, eh] = o === 'portrait' ? [w * r, h * r] : [h * r, w * r];
    assert.deepEqual([pw, ph], [ew, eh], href);
  }
});

test('no iOS callout on a long press, and no full-screen button without full screen', () => {
  assert.match(read('../src/ui/mobile.css'), /body\.mobile \{ -webkit-touch-callout: none; \}/);
  assert.match(read('../src/ui/ui.ts'), /if \(!document\.fullscreenEnabled\) \{[^}]*hidden = true/);
});

test('the service worker takes the page and version.json from the network first, and only hashed assets from its cache', () => {
  const sw = read('../public/sw.js');
  assert.match(sw, /version\.json'\)\) return;/, 'version.json is never answered from a cache');
  assert.match(sw, /r\.mode === 'navigate'\) \{ e\.respondWith\(page\(r\)\)/);
  assert.match(sw, /async function page\(r\) \{[\s\S]*?const res = await fetch\(r\);/, 'the page tries the network before the cache');
  assert.match(sw, /u\.origin !== self\.location\.origin\) return;/, 'other sites (the relays) are left alone');
  assert.match(read('../src/main.ts'), /!import\.meta\.env\.DEV && 'serviceWorker' in navigator && isSecureContext\) navigator\.serviceWorker\.register\('\.\/sw\.js'\)/);
});
