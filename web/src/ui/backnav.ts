// The browser's back gesture and button (touch audit T7). Nothing handled `popstate` (the game only uses replaceState), so Android's back gesture, or Safari's
// left-edge swipe in a tab, left the game instead of closing what was open. Now, while a pop-up page, the action menu or (on a phone in portrait) the open bottom
// sheet is up, one extra history entry is kept; going back pops it and closes the topmost of those instead. When everything was closed some other way the entry
// is taken back off, so the next back gesture leaves the page as it always did.

import { modals } from './modal';

export interface BackLayer {
  /** True while this layer is open. */
  open: () => boolean;
  /** Close it (the topmost open layer is closed first). */
  close: () => void;
}

/** Layers in order, top first: the first open one is what a back gesture closes. */
export function initBackNav(layers: BackLayer[]) {
  let pushed = false;     // our entry is on top of the history
  let ignore = 0;         // popstates we caused ourselves (history.back after everything closed)
  const anyOpen = () => layers.some(l => l.open());
  const settle = () => {
    if (anyOpen() && !pushed) { pushed = true; history.pushState({ flandersUi: 1 }, '', location.href); }
    else if (!anyOpen() && pushed) { pushed = false; ignore++; history.back(); }
  };
  let queued = false;
  addEventListener('popstate', () => {
    const wasOurs = pushed;
    pushed = (history.state as { flandersUi?: number } | null)?.flandersUi === 1;   // (normally false now: our entry was just popped)
    if (ignore > 0) { ignore--; soon(); return; }   // our own history.back(): only check the entry is right again
    if (!wasOurs || pushed) return;   // a back past our entry, or a forward: not ours to handle
    layers.find(l => l.open())?.close();
    soon();   // still something open: keep an entry for the next back gesture
  });
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; settle(); }); } };
  new MutationObserver(soon).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  addEventListener('resize', soon);   // (the sheet only counts in portrait)
  soon();
}

/** The standard layers: the action menu, then the pop-up pages (top one first), then a phone's open bottom sheet. */
export function standardLayers(ui: { ctxOpen(): boolean; closeCtx(): void; toggleLedger(): void }): BackLayer[] {
  const ledger = () => document.getElementById('ledger');
  const sheetOpen = () => {
    const l = ledger();
    return !!l && !l.hidden && document.body.classList.contains('phone') && matchMedia('(orientation: portrait)').matches && !l.classList.contains('min');
  };
  return [
    { open: () => ui.ctxOpen(), close: () => ui.closeCtx() },
    { open: () => modals.any(), close: () => { modals.closeTop(); } },
    { open: sheetOpen, close: () => ui.toggleLedger() },
  ];
}
