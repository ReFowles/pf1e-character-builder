<script lang="ts">
  import { readJson } from '../storage/json';
  import { rolls } from './rolls.svelte';

  const KEY = 'pf1e:rollFabPos';
  const SIZE = 48;
  const MARGIN = 8;
  /** Offset from the default bottom-right corner, in px (negative = further left/up). */
  let pos = $state(readJson<{ x: number; y: number }>(KEY, { x: 0, y: 0 }));
  let drag: { px: number; py: number; x: number; y: number; moved: boolean } | null = null;
  let suppressClick = false;

  /** Keep the button fully on screen. */
  function clamp(x: number, y: number) {
    const minX = -(window.innerWidth - SIZE - 16 - MARGIN);
    const minY = -(window.innerHeight - SIZE - 16 - MARGIN);
    return { x: Math.min(0, Math.max(minX, x)), y: Math.min(0, Math.max(minY, y)) };
  }
  function down(e: PointerEvent) {
    drag = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y, moved: false };
  }
  function move(e: PointerEvent) {
    if (!drag) return;
    const dx = e.clientX - drag.px;
    const dy = e.clientY - drag.py;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.moved = true;
    pos = clamp(drag.x + dx, drag.y + dy);
  }
  function up() {
    if (drag?.moved) {
      suppressClick = true;
      localStorage.setItem(KEY, JSON.stringify(pos));
    }
    drag = null;
  }
  function click() {
    if (suppressClick) suppressClick = false;
    else rolls.toggle();
  }
</script>

<svelte:window onresize={() => (pos = clamp(pos.x, pos.y))} />

<!-- Floating roll log button, bottom right on every tab. Faded on small screens and draggable out of the way. -->
<button
  type="button"
  class="fixed right-4 bottom-4 z-40 flex size-12 touch-none items-center justify-center rounded-full bg-accent text-paper shadow-lg transition-[transform,opacity] hover:scale-105 hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-60 print:hidden"
  style:translate="{pos.x}px {pos.y}px"
  title="Roll log and dice (drag to move)"
  data-tour="rolls"
  aria-label="Roll log{rolls.unread ? ` (${rolls.unread} new)` : ''}"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onclick={click}
>
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" class="size-6" aria-hidden="true">
    <path d="M10 1.8 17.2 6v8L10 18.2 2.8 14V6L10 1.8Z" />
    <path d="M10 1.8 6 8.5h8L10 1.8ZM2.8 6 6 8.5 4.2 13.3 2.8 14M17.2 6 14 8.5l1.8 4.8 1.4.7M6 8.5l1.6 5.3h4.8L14 8.5M7.6 13.8 10 18.2l2.4-4.4" />
  </svg>
  {#if rolls.unread}<span class="roll-badge">{rolls.unread}</span>{/if}
</button>
