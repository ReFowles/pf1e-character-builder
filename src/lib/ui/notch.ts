// Character tab: Traits spans the full width under Bio and wraps around the
// Portrait, which sits in a notch cut from its top right corner. Rows beside the
// portrait step in; rows below it use the whole width.
//
// Usage: <div class="character-grid" use:notch={{ section: 'traits', around: 'portrait' }}>.
// Runs only while the container is a grid and the two sit side by side (desktop
// and print); otherwise it clears itself. CSS: .notched in app.css.
import { withTabShown } from './spillover';

export interface NotchOptions {
  /** data-section id of the section that wraps. */
  section: string;
  /** data-section id of the section it wraps around. */
  around: string;
}

// The parts of a section that step in while they start beside the obstacle.
const PARTS = ':scope > .section-head, :scope > .section-body .dyn-table > :is(thead, tbody), :scope > .section-body > :not(:has(.dyn-table))';

export function notch(node: HTMLElement, options: NotchOptions) {
  let opts = options;
  const find = (id: string) => node.querySelector<HTMLElement>(`:scope > [data-section="${id}"]`);

  function clear(el: HTMLElement | null) {
    if (!el) return;
    el.classList.remove('notched');
    el.style.removeProperty('--notch-w');
    el.style.removeProperty('--notch-h');
    for (const part of el.querySelectorAll<HTMLElement>(PARTS)) {
      part.style.marginRight = '';
      part.style.width = '';
    }
  }

  function measure() {
    const el = find(opts.section);
    const obstacle = find(opts.around);
    clear(el);
    if (!el || !obstacle) return;
    const style = getComputedStyle(node);
    if (style.display !== 'grid') return;
    const a = el.getBoundingClientRect();
    const b = obstacle.getBoundingClientRect();
    // Hidden, or not beside it (single column).
    if (!b.height || b.left <= a.left + 1 || b.right < a.right - 1) return;
    const colGap = parseFloat(style.columnGap) || 0;
    const rowGap = parseFloat(style.rowGap) || 0;
    if (b.bottom + rowGap <= a.top) return;

    el.classList.add('notched');
    const limit = b.left - colGap;
    // Top down: stepping a part in can shift the ones after it.
    for (const part of el.querySelectorAll<HTMLElement>(PARTS)) {
      const r = part.getBoundingClientRect();
      if (r.top >= b.bottom || r.right <= limit) continue;
      const by = r.right - limit;
      if (getComputedStyle(part).display === 'table') part.style.width = `calc(100% - ${by}px)`;
      else part.style.marginRight = `${by}px`;
    }
    const h = Math.min(b.bottom + rowGap - a.top, el.getBoundingClientRect().height);
    el.style.setProperty('--notch-w', `${a.right - limit}px`);
    el.style.setProperty('--notch-h', `${h}px`);
  }

  const layout = () => withTabShown(node, measure);

  const ro = new ResizeObserver(layout);
  const observe = () => {
    ro.disconnect();
    ro.observe(node);
    for (const id of [opts.section, opts.around]) {
      const el = find(id);
      if (el) ro.observe(el);
    }
  };
  observe();
  layout();
  // Rows come and go, sections are hidden or collapsed: re-observe and re-layout.
  const mo = new MutationObserver(() => {
    observe();
    layout();
  });
  mo.observe(node, { childList: true, subtree: true });
  const print = matchMedia('print');
  print.addEventListener('change', layout);
  addEventListener('beforeprint', layout);

  return {
    update(next: NotchOptions) {
      opts = next;
      observe();
      layout();
    },
    destroy() {
      ro.disconnect();
      mo.disconnect();
      print.removeEventListener('change', layout);
      removeEventListener('beforeprint', layout);
      clear(find(opts.section));
    },
  };
}
