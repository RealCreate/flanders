// Words for a finger instead of a mouse. Hints and notices are written for a mouse ("click", "right-click", "Shift+click"); on a phone or tablet they are shown
// through this, so they name the gestures that exist there. No imports: tests load it under plain node.

const RULES: [RegExp, string][] = [
  [/\bShift[+-]click(?:ing|s)?\b/gi, 'tap with Select more on'],
  [/\bRight[- ]click(?:ing)?\b/g, 'Hold'], [/\bright[- ]click(?:ing)?\b/g, 'hold'],
  [/\bRight[- ]clicks\b/g, 'Holds'], [/\bright[- ]clicks\b/g, 'holds'],
  [/\bDouble[- ]click\b/g, 'Double-tap'], [/\bdouble[- ]click\b/g, 'double-tap'],
  [/\bClicking\b/g, 'Tapping'], [/\bclicking\b/g, 'tapping'],
  [/\bClicked\b/g, 'Tapped'], [/\bclicked\b/g, 'tapped'],
  [/\bClicks\b/g, 'Taps'], [/\bclicks\b/g, 'taps'],
  [/\bClick\b/g, 'Tap'], [/\bclick\b/g, 'tap'],
  [/\bLeft-drag\b/g, 'Drag'], [/\bleft-drag\b/g, 'drag'],
];

/** The same text with mouse words turned into touch words ("right-click" → "hold", "click" → "tap", "Shift+click" → "tap with Select more on"). */
export function touchWording(text: string): string {
  let t = text;
  for (const [re, to] of RULES) t = t.replace(re, to);
  return t;
}

/** A hint for a finger: the parts that only a keyboard or a mouse can do (a key in <kbd>, Ctrl, Shift, Alt, Esc, the mouse wheel, dragging a box) are left out, and the rest
 *  is put in touch words. Hints are " · "-separated parts, so a part goes whole. On a phone the army hint listed G, B and Esc and Ctrl+right-click. */
export function touchHint(text: string): string {
  const keyboardOnly = /<kbd>|\b(Ctrl|Shift|Alt|Esc|Cmd)\b|\bwheel\b|drag a box|right-drag/i;
  const parts = text.split(' · ').filter(p => !keyboardOnly.test(p));
  return touchWording(parts.length ? parts.join(' · ') : text.replace(/<kbd>.*?<\/kbd>/g, '').trim());
}

/** The little of the DOM that `touchTree` needs (so a plain object tree can stand in for it in a test). */
export interface TouchNode { nodeType: number; nodeValue: string | null; childNodes: ArrayLike<TouchNode>; nodeName?: string; getAttribute?(n: string): string | null; setAttribute?(n: string, v: string): void }
const SKIP = new Set(['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA', 'CANVAS', 'KBD']);
/** Turn the mouse words of the interface's fixed text (the markup written once: panel help, captions, `title` and `data-tip`) into touch words, in place.
 *  Text the game writes later goes through `touchWording` when it is shown (hints, tooltips, the battle bar). "Click" on a touch screen: audit L3. */
export function touchTree(n: TouchNode) {
  if (n.nodeType === 3) { const v = n.nodeValue ?? ''; const t = touchWording(v); if (t !== v) n.nodeValue = t; return; }
  if (n.nodeType !== 1 || SKIP.has(n.nodeName ?? '')) return;
  for (const a of ['title', 'data-tip', 'aria-label']) { const v = n.getAttribute?.(a); if (v) { const t = touchWording(v); if (t !== v) n.setAttribute?.(a, t); } }
  for (let i = 0; i < n.childNodes.length; i++) touchTree(n.childNodes[i]);
}
