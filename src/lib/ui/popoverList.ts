export function placeList(anchor: HTMLElement, list: HTMLElement) {
  const r = anchor.getBoundingClientRect();
  list.style.minWidth = `${r.width}px`;
  list.style.left = `${Math.max(4, Math.min(r.left, innerWidth - list.offsetWidth - 4))}px`;
  const below = innerHeight - r.bottom;
  list.style.top = below < list.offsetHeight + 8 && r.top > below ? `${r.top - list.offsetHeight - 2}px` : `${r.bottom + 2}px`;
}

export function scrollAction(e: Event, anchor: HTMLElement, list: HTMLElement, openedAt: number): 'place' | 'hide' | null {
  const t = e.target as Node;
  if (list.contains(t) || !(t === document || t.contains(anchor))) return null;
  return Date.now() - openedAt < 250 ? 'place' : 'hide';
}

export function revealInList(list: HTMLElement, el: HTMLElement | null) {
  if (!el) return;
  const l = list.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.top < l.top) list.scrollTop -= l.top - r.top;
  else if (r.bottom > l.bottom) list.scrollTop += r.bottom - l.bottom;
}
