// On a phone or tablet the guide card, the toasts, the minimap and the hint all want the bottom of the screen, and they used to lie on top of each other (audit L1).
// Each corner is now one column, stacked from the bottom: mobile.css places them, and this keeps the heights it needs in CSS variables on <body>:
// --guide-h (the guide card, 0 when it is not up), --mm-h and --mm-w (the minimap card), --hint-h (the hint), --cs-h (the card of the armies selected on the map),
// and the classes `guide-up` and `army-card`.
// The desktop layout uses them as well (style.css).

export function initStack() {
  const body = document.body;   // (on a desktop too: the guide card stood over the minimap there as well)
  const shown = (e: HTMLElement | null): e is HTMLElement => !!e && !e.hidden && e.getClientRects().length > 0 && e.offsetHeight > 0;   // (not offsetParent: these are position: fixed, which has none)
  let queued = false;
  const update = () => {
    queued = false;
    const guide = document.getElementById('tutorial'), mm = document.getElementById('minimap-card'), hint = document.getElementById('hint'), card = document.getElementById('cs-sel');
    const set = (name: string, px: number) => { const v = `${Math.round(px)}px`; if (body.style.getPropertyValue(name) !== v) body.style.setProperty(name, v); };
    set('--guide-h', shown(guide) ? guide.offsetHeight : 0);
    set('--mm-h', shown(mm) ? mm.offsetHeight : 0);
    set('--mm-w', shown(mm) ? mm.offsetWidth : 0);
    set('--hint-h', shown(hint) ? hint.offsetHeight : 0);
    set('--cs-h', shown(card) ? card.offsetHeight : 0);
    body.classList.toggle('guide-up', shown(guide));
    body.classList.toggle('army-card', !!card && !card.hidden);   // (by `hidden`, not by size: the rules this class switches on are what let it show)
  };
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  const sizes = new ResizeObserver(soon);
  const watch = () => { for (const id of ['tutorial', 'minimap-card', 'hint', 'cs-sel']) { const e = document.getElementById(id); if (e && !e.dataset.stacked) { e.dataset.stacked = '1'; sizes.observe(e); } } soon(); };
  // the guide card comes and goes (tutorial.ts adds and removes it); the others are hidden and shown
  new MutationObserver(watch).observe(body, { childList: true, subtree: false });
  new MutationObserver(soon).observe(body, { subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  addEventListener('resize', soon);
  watch();
}
