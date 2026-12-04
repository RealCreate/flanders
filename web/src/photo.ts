import { icon } from './ui/icons';
// Photo mode: hides the interface so you can fly the camera and save a picture of your village. F9 (or the camera button in Settings → Display) toggles it.
const STYLE_ID = 'photo-style';
const CSS = `
body.photo-mode #app > *:not(#stage) { display: none !important; }
body.photo-mode #stage .vignette, body.photo-mode #stage #labels { display: none !important; }
#photo-bar { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 70; display: flex; gap: 8px; align-items: center; padding: 8px 12px; border-radius: 8px;
  background: #1d150dd9; border: 1px solid #c9a24a; color: #f1e4c3; font: 14px system-ui, sans-serif; opacity: .35; transition: opacity .25s; }
#photo-bar:hover, #photo-bar:focus-within { opacity: 1; }
#photo-bar label { display: flex; gap: 6px; align-items: center; }
#photo-bar > * { white-space: nowrap; }
#photo-bar input[type=range] { width: 130px; accent-color: #c9a24a; }
#photo-bar button { cursor: pointer; padding: 6px 12px; border-radius: 6px; border: 1px solid #c9a24a; background: #3a2c18; color: #f1e4c3; font: inherit; }
`;

let bar: HTMLElement | null = null;

export const photoModeOn = () => document.body.classList.contains('photo-mode');

/** What photo mode can change in the picture: the time of day (a day phase, 0..1, 0.5 noon; null gives the light back to the game's clock) and the miniature blur. */
export interface PhotoControls {
  phase: () => number;
  setPhase: (p: number | null) => void;
  blur: () => boolean;
  setBlur: (on: boolean | null) => void;   // (null: back to the setting)
}
/** The name of a time of day, for the slider. */
export function phaseName(p: number): string {
  const q = ((p % 1) + 1) % 1;
  return q < 0.2 || q >= 0.82 ? 'Night' : q < 0.3 ? 'Dawn' : q < 0.44 ? 'Morning' : q < 0.56 ? 'Noon' : q < 0.7 ? 'Afternoon' : 'Dusk';
}

/** Turn photo mode on or off. `draw` must render one frame to the canvas right now (the picture is taken from it); `canvas` is the game canvas. */
export function togglePhotoMode(canvas: HTMLCanvasElement, draw: () => void, toast: (m: string) => void, controls?: PhotoControls) {
  if (photoModeOn()) { document.body.classList.remove('photo-mode'); bar?.remove(); bar = null; controls?.setPhase(null); controls?.setBlur(null); return; }
  if (!document.getElementById(STYLE_ID)) { const st = document.createElement('style'); st.id = STYLE_ID; st.textContent = CSS; document.head.appendChild(st); }
  document.body.classList.add('photo-mode');
  bar = document.createElement('div'); bar.id = 'photo-bar'; bar.setAttribute('role', 'toolbar');
  const note = document.createElement('span'); note.textContent = 'Photo mode · move the camera as usual';
  const shot = document.createElement('button'); shot.innerHTML = `${icon('camera', 16, { mono: true })} Save picture`; shot.onclick = () => savePicture(canvas, draw, toast);
  const exit = document.createElement('button'); exit.textContent = 'Back to the game (F9)'; exit.onclick = () => togglePhotoMode(canvas, draw, toast, controls);
  bar.append(note);
  if (controls) {   // the light of any hour (the game's clock takes it back when photo mode ends) and the tilt-shift look
    const time = document.createElement('label'), range = document.createElement('input'), name = document.createElement('span');
    range.type = 'range'; range.min = '0.18'; range.max = '0.84'; range.step = '0.005'; range.value = String(Math.min(0.84, Math.max(0.18, controls.phase())));
    range.setAttribute('aria-label', 'Time of day'); name.textContent = phaseName(controls.phase()); name.style.minWidth = '6.5em';
    range.oninput = () => { const p = Number(range.value); controls.setPhase(p); name.textContent = phaseName(p); };
    time.append('Light', range, name);
    const blur = document.createElement('label'), box = document.createElement('input');
    box.type = 'checkbox'; box.checked = controls.blur(); box.onchange = () => controls.setBlur(box.checked);
    blur.append(box, 'Miniature blur');
    bar.append(time, blur);
  }
  bar.append(shot, exit); document.body.appendChild(bar);
}

/** Save what the camera sees as a PNG file. */
export function savePicture(canvas: HTMLCanvasElement, draw: () => void, toast: (m: string) => void) {
  draw();   // the canvas is only readable straight after drawing it
  canvas.toBlob(blob => {
    if (!blob) { toast('Could not take the picture.'); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `flanders-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }, 'image/png');
}
