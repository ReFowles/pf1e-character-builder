export interface SpilloverOptions {
  keepNarrow: number;
}

export function spillover(node: HTMLElement, options: SpilloverOptions) {
  let opts = options;

  function parts() {
    const right = node.querySelector<HTMLElement>(':scope > .core-right');
    const items = [...node.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el !== right);
    return { right, items };
  }

  function clear() {
    const { right, items } = parts();
    node.style.gridTemplateRows = '';
    if (right) right.style.gridRow = '';
    for (const el of items) {
      el.style.gridRow = '';
      el.classList.remove('core-wide');
    }
  }

  function layout() {
    if (node.getClientRects().length) return measure();
    const host = node.closest<HTMLElement>('.screen-hidden');
    if (!host) return;
    host.classList.remove('screen-hidden');
    try {
      measure();
    } finally {
      host.classList.add('screen-hidden');
    }
  }

  function measure() {
    const { right, items } = parts();
    if (!right || getComputedStyle(node).display !== 'grid') return clear();
    items.forEach((el, i) => {
      el.classList.remove('core-wide');
      el.style.gridRow = String(i + 1);
    });
    right.style.gridRow = `1 / span ${items.length}`;
    node.style.gridTemplateRows = '';

    const gap = parseFloat(getComputedStyle(node).rowGap) || 0;
    const target = right.offsetHeight;
    let k = items.length;
    let stacked = 0;
    for (let i = 0; i < items.length; i++) {
      stacked += items[i].offsetHeight + (i ? gap : 0);
      if (i + 1 >= opts.keepNarrow && stacked >= target) {
        k = i + 1;
        break;
      }
    }
    items.forEach((el, i) => el.classList.toggle('core-wide', i >= k));
    right.style.gridRow = `1 / span ${k}`;
    node.style.gridTemplateRows = `${'auto '.repeat(k - 1)}minmax(auto, 1fr)`;
  }

  const ro = new ResizeObserver(layout);
  const observe = () => {
    ro.disconnect();
    ro.observe(node);
    for (const el of node.querySelectorAll(':scope > *, :scope > .core-right > *')) ro.observe(el);
  };
  observe();
  layout();
  const mo = new MutationObserver(() => {
    observe();
    layout();
  });
  mo.observe(node, { childList: true, subtree: false });
  const print = matchMedia('print');
  print.addEventListener('change', layout);
  addEventListener('beforeprint', layout);

  return {
    update(next: SpilloverOptions) {
      opts = next;
      layout();
    },
    destroy() {
      ro.disconnect();
      mo.disconnect();
      print.removeEventListener('change', layout);
      removeEventListener('beforeprint', layout);
      clear();
    },
  };
}
