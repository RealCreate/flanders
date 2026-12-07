import './crown-editor.css';
import init, { World } from './wasm/game_core.js';

const fields = [
  ['Gate angle (degrees from east towards south)', 0, 359],
  ['Outer tower spacing (wall pieces)', 4, 12],
  ['Inner tower spacing (wall pieces)', 4, 12],
  ['Outer wall tier', 2, 3],
  ['Inner wall tier', 2, 3],
  ['Keep east offset', -12, 12],
  ['Keep south offset', -46, -34],
  ['Keep rotation (eighth turns)', 0, 7],
] as const;
const draftKey = 'flanders:crown-castle-draft';
const form = document.querySelector<HTMLFormElement>('#layout')!;
const fieldList = document.querySelector('#fields')!;
const status = document.querySelector('#status')!;
const canvas = document.querySelector<HTMLCanvasElement>('#castle')!;
const ctx = canvas.getContext('2d')!;
const loaded = await init().then(() => true, () => false);
if (loaded) mountEditor();
else status.textContent = 'The game engine failed to load. Reload the page to retry.';

function draw(world: World) {
  const b = world.buildings_flat();
  const scale = canvas.width / 224;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#303d2d';
  ctx.beginPath(); ctx.arc(0, 0, 94, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b7bdac';
  ctx.font = '6px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, -103);
  for (let i = 0; i < b.length; i += 10) {
    const [kind, tier, x, z, turn] = b.subarray(i, i + 5);
    const dx = x - world.origin_x(), dz = z - world.origin_y();
    if (Math.hypot(dx, dz) > 102) continue;
    ctx.save();
    ctx.translate(dx, dz);
    if (kind === 2 || kind === 3) {
      ctx.fillStyle = kind === 3 ? '#e0cba0' : tier === 3 ? '#d2c8ba' : '#aca293';
      ctx.beginPath(); ctx.arc(0, 0, kind === 3 ? 3.2 : 3.8, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 22 || kind === 26 || kind === 15) {
      ctx.rotate(-turn * Math.PI / 4);
      ctx.fillStyle = kind === 22 ? '#bd9271' : kind === 26 ? '#e0a45f' : '#889e83';
      const [width, depth] = kind === 22 ? [8, 4] : kind === 26 ? [12, 10] : [32, 27];
      ctx.fillRect(-width / 2, -depth / 2, width, depth);
    }
    ctx.restore();
  }
  ctx.restore();
}

function mountEditor() {
  const shipped = Array.from(World.royal_castle_layout());
  const inputs = fields.map(([name, min, max]) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'number';
    input.min = String(min);
    input.max = String(max);
    input.step = '1';
    input.required = true;
    label.append(name, input);
    fieldList.append(label);
    return input;
  });

  function apply(layout: unknown) {
    if (!Array.isArray(layout) || layout.length !== fields.length + 1 || layout[0] !== shipped[0]
      || fields.some(([, min, max], i) => !Number.isInteger(layout[i + 1]) || layout[i + 1] < min || layout[i + 1] > max)) {
      status.textContent = 'Invalid layout. Use a layout downloaded from this editor.';
      return false;
    }
    const world = World.preview_royal_castle(1337n, Int32Array.from(layout));
    if (!world) {
      status.textContent = 'The game engine rejected this layout.';
      return false;
    }
    try { draw(world); } finally { world.free(); }
    inputs.forEach((input, i) => { input.value = String(layout[i + 1]); });
    try {
      localStorage.setItem(draftKey, JSON.stringify(layout));
      status.textContent = 'Preview updated. Draft saved in this browser.';
    } catch { status.textContent = 'Preview updated. Download the draft to keep it.'; }
    return true;
  }

  function current() { return [shipped[0], ...inputs.map(input => input.valueAsNumber)]; }

  form.onsubmit = event => { event.preventDefault(); apply(current()); };
  document.querySelector<HTMLButtonElement>('#reset')!.onclick = () => apply(shipped);
  document.querySelector<HTMLInputElement>('#import-layout')!.onchange = async event => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > 4096) throw new Error('Layout is too large');
      apply(JSON.parse(await file.text()));
    } catch { status.textContent = 'Could not read the layout file.'; }
  };
  document.querySelector<HTMLButtonElement>('#export-layout')!.onclick = () => {
    const layout = current();
    if (!form.reportValidity() || !apply(layout)) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(layout) + '\n'], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.download = 'royal_castle_layout.json';
    anchor.href = url;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  try {
    const draft = localStorage.getItem(draftKey);
    if (draft && apply(JSON.parse(draft))) return;
  } catch { /* Start from the shipped layout if a local draft is unreadable. */ }
  apply(shipped);
}
