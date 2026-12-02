<script lang="ts">
  import { tick } from 'svelte';
  import { fmt } from '../ui/format';
  import TrashIcon from '../ui/TrashIcon.svelte';
  import InfoPopover from '../ui/InfoPopover.svelte';
  import InfoTips from '../ui/InfoTips.svelte';
  import { joinTerms, parseGroups } from './notation';
  import { roll, rolls } from './rolls.svelte';
  import type { RollResult } from './roll';

  /** The hover tooltips of the roll log and its button, spelled out for the ℹ popover (phones have no hover). */
  const TIPS = [
    ['Dice button (bottom right)', 'Opens the roll log. Drag it to move it out of the way. A number shows rolls you have not looked at yet.'],
    ['↻ (Roll again)', 'Roll this same roll again.'],
    ['Delete (trash)', 'Remove this roll from the log.'],
    ['d4 … d100', 'Roll one die of that size at once. The − and + beside it add or remove dice for a combined roll.'],
    ['d + sides box', 'Roll one die with the number of sides typed in the box (rolled instantly, without the 3D dice).'],
    ['Modifier and Add', 'Adds the chosen dice to the roll as a group together with this flat modifier, so you can build rolls like (1d6+2)+(3d4+4).'],
    ['Expression line', 'The roll that will be made, e.g. 2d6+3. Hover or tap it to see the whole text if it is cut off.'],
    ['Type a roll', 'Type notation such as d20+5 or (1d6+2)+(3d4+4) and press Go.'],
    ['Clear', 'Empty the roll log.'],
  ] as const;

  const DICE = [4, 6, 8, 10, 12, 20, 100];
  const MAX_COUNT = 50;

  /** A dice group with its flat modifier, e.g. 1d6+2. */
  interface Group {
    terms: string[];
    modifier: number;
  }

  /** Dice picked in the tray right now (not yet added as a group). */
  let counts = $state<Record<number, number>>({});
  let customCount = $state(0);
  /** Sides of the custom die; blank until the user types them. */
  let customSides = $state<number | null>(null);
  let modifierInput = $state(0);
  /** Committed groups, in the order they were added with Add. */
  let groups = $state<Group[]>([]);
  let list: HTMLOListElement | undefined = $state();
  let trayOpen = $state(true);
  let typed = $state('');
  /** The typed text as line items (parentheses make groups); null when blank or unreadable. */
  const typedGroups = $derived(parseGroups(typed));

  function rollTyped() {
    if (!typedGroups || rolls.busy) return;
    const [first, ...rest] = typedGroups;
    const title = typedGroups.length > 1 ? joinTerms(typedGroups.map((g) => `(${g})`)) : first;
    void roll({ title, notation: first, extras: rest.map((g) => ({ label: '', notation: g })) });
    typed = '';
  }
  /** One die of this type, straight away; leaves the tray's picks alone. */
  function quickRoll(sides: number) {
    if (rolls.busy) return;
    void roll({ title: `d${sides}`, notation: `1d${sides}` });
  }

  /** Roll the same thing again: same notation, multiplier, sources and extra dice. */
  function reroll(r: RollResult) {
    void roll({
      title: r.title,
      subtitle: r.subtitle,
      notation: r.notation,
      multiplier: r.multiplier,
      parts: r.parts,
      extras: r.extras?.map((e) => ({ label: e.label, notation: e.notation })),
    });
  }

  const customOk = $derived(customSides !== null && Number.isInteger(customSides) && customSides >= 2 && customSides <= 1000);
  const pendingTerms = $derived([
    ...DICE.filter((d) => counts[d]).map((d) => `${counts[d]}d${d}`),
    ...(customCount !== 0 && customOk ? [`${customCount}d${customSides}`] : []),
  ]);
  const hasPending = $derived(pendingTerms.length > 0);
  /** Committed groups plus whatever is picked right now. */
  const all = $derived<Group[]>(hasPending ? [...groups, { terms: pendingTerms, modifier: 0 }] : groups);

  const groupText = (g: Group) => joinTerms(g.terms) + (g.modifier ? (g.modifier > 0 ? `+${g.modifier}` : `${g.modifier}`) : '');
  /** Several groups read as (1d6+2)+(3d4+4); one group reads plainly. */
  const expression = $derived(all.length > 1 ? all.map((g) => `(${groupText(g)})`).join('+') : all.length ? groupText(all[0]) : '');
  const notation = $derived(joinTerms(all.map(groupText)));

  function bump(sides: number, by: number) {
    counts[sides] = Math.max(-MAX_COUNT, Math.min(MAX_COUNT, (counts[sides] ?? 0) + by));
  }
  function clearPending() {
    counts = {};
    customCount = 0;
  }
  /** Commit the picked dice as a group with the modifier typed next to Add. */
  function addModifier() {
    if (!hasPending) return;
    groups = [...groups, { terms: pendingTerms, modifier: Number.isFinite(modifierInput) ? Math.trunc(modifierInput) : 0 }];
    clearPending();
    modifierInput = 0;
  }
  function rollTray() {
    if (!notation) return;
    // Each group is its own line item: the first is the main roll, the rest are extras (no damage type label).
    const [first, ...rest] = all;
    void roll({ title: notation, notation: groupText(first), extras: rest.map((g) => ({ label: '', notation: groupText(g) })) });
    groups = [];
    clearPending();
    modifierInput = 0;
  }
  function resetTray() {
    groups = [];
    clearPending();
    modifierInput = 0;
  }

  // Newest at the bottom, like a chat: keep it scrolled to the end.
  $effect(() => {
    void rolls.entries.length;
    if (rolls.open) tick().then(() => list?.scrollTo({ top: list.scrollHeight }));
  });

  const time = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  /** The main line's own total: its dice and modifier, times any critical multiplier (extras are never multiplied). */
  const mainTotal = (r: { dice: { sign: 1 | -1; value: number }[]; modifier: number; multiplier?: number }) =>
    (r.dice.reduce((s, d) => s + d.sign * d.value, 0) + r.modifier) * (r.multiplier ?? 1);
  // Everything a critical multiplies sits in brackets, followed by the multiplier.
  const partsText = (r: { parts: { source: string; value: number }[]; modifier: number; multiplier?: number }) => {
    const text = r.parts.length ? r.parts.map((p) => `${fmt(p.value)} ${p.source}`).join(' · ') : r.modifier ? `${fmt(r.modifier)} modifier` : '';
    if (!text) return '';
    return r.multiplier && r.multiplier !== 1 ? `(${text}) ×${r.multiplier}` : text;
  };
</script>

{#if rolls.open}
  <div class="fixed inset-0 z-40 bg-scrim print:hidden" role="presentation" onclick={() => rolls.toggle(false)}></div>
  <aside class="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-paper shadow-xl print:hidden" aria-label="Roll log">
    <div class="flex items-center gap-2 border-b border-ink/20 px-4 py-2">
      <h2 class="font-display text-lg font-bold">Rolls</h2>
      {#if rolls.entries.length}
        <button type="button" class="btn ml-auto text-xs" onclick={() => rolls.clear()}>Clear</button>
      {/if}
      <InfoPopover title="Rolls" class={rolls.entries.length ? '' : 'ml-auto'}><InfoTips tips={TIPS} /></InfoPopover>
      <button type="button" class="icon-btn" aria-label="Close" onclick={() => rolls.toggle(false)}>✕</button>
    </div>

    <ol bind:this={list} class="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-3" aria-live="polite">
      {#each rolls.entries as r (r.id)}
        {@const mixed = new Set(r.dice.map((d) => d.sides)).size > 1}
        <li class="rounded-md border border-ink/15 bg-parchment/60 px-3 py-2" data-roll data-total={r.total} data-dice={r.dice.map((d) => d.value).join(',')}>
          <div class="flex items-baseline gap-2">
            <span class="font-semibold">{r.title}</span>
            {#if r.subtitle}<span class="text-xs opacity-60">{r.subtitle}</span>{/if}
            <time class="ml-auto text-xs opacity-50" datetime={new Date(r.at).toISOString()}>{time(r.at)}</time>
            <button type="button" class="icon-btn size-5" aria-label="Reroll {r.title}" title="Roll this again" onclick={() => reroll(r)}>↻</button>
            <button type="button" class="icon-btn size-5 text-accent" aria-label="Delete roll {r.title}" title="Delete this roll" onclick={() => rolls.remove(r.id)}>
              <TrashIcon class="size-3.5" />
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <span class="font-mono text-xs opacity-60">{r.notation}</span>
            {#each r.dice as d, i (i)}
              <span
                class={['chip min-w-6 justify-center gap-0.5 font-bold tabular-nums', { 'bg-gold text-paper': d.sides === 20 && d.value === 20, 'bg-accent text-paper': d.sides === 20 && d.value === 1 }]}
                title="d{d.sides}"
              >
                {#if mixed}<span class="text-[0.6rem] font-normal opacity-70">d{d.sides}</span>{/if}
                {d.sign < 0 ? '-' : ''}{d.value}
              </span>
            {/each}
            {#if r.extras?.length}
              <!-- Several line items: the main line gets its own total, as the extras do; the sum goes to the Total row below. -->
              <span class="ml-auto text-sm font-semibold tabular-nums" data-main-total={mainTotal(r)}>{mainTotal(r)}</span>
            {:else}
              <span class="ml-auto text-2xl font-bold tabular-nums">{r.total}</span>
            {/if}
          </div>
          {#if partsText(r)}<div class="text-xs opacity-70">{partsText(r)}</div>{/if}
          {#each r.extras ?? [] as x, xi (xi)}
            <!-- Extra damage (Flaming, sneak attack…): added after any critical multiplier. -->
            <div class="mt-1 flex flex-wrap items-center gap-1" data-extra={x.label} data-total={x.total}>
              <span class="font-mono text-xs opacity-60">{x.notation.startsWith('-') ? '' : '+'}{x.notation}</span>
              {#each x.dice as d, i (i)}
                <span class="chip min-w-6 justify-center font-bold tabular-nums" title="d{d.sides}">{d.sign < 0 ? '-' : ''}{d.value}</span>
              {/each}
              {#if x.label}<span class="text-xs opacity-70">{x.label}</span>{/if}
              <span class="ml-auto text-sm font-semibold tabular-nums">{x.total}</span>
            </div>
          {/each}
          {#if r.extras?.length}
            <div class="mt-1 flex items-baseline justify-end gap-2 border-t border-ink/10 pt-1">
              <span class="text-xs opacity-70">Total</span>
              <span class="text-2xl font-bold tabular-nums">{r.total}</span>
            </div>
          {/if}
        </li>
      {:else}
        <li class="text-sm italic opacity-50">Click a number on the sheet (initiative, saves, attacks, skills…) or build a roll in the tray below.</li>
      {/each}
    </ol>

    <!-- Tray at the bottom: pick dice, add a modifier to each group, then roll them together. -->
    <div class="flex flex-col gap-2 border-t border-ink/20 px-4 py-2" role="group" aria-label="Dice tray">
      <div class="flex items-center gap-2">
        <button type="button" class="flex items-center gap-1 text-sm font-semibold" aria-expanded={trayOpen} onclick={() => (trayOpen = !trayOpen)}>
          <span aria-hidden="true" class={['inline-block transition-transform', { '-rotate-90': !trayOpen }]}>▾</span>
          Dice tray
        </button>
        {#if !trayOpen && expression}<span class="min-w-0 flex-1 truncate font-mono text-xs opacity-70">{expression}</span>{/if}
      </div>
      <form class="flex items-center gap-2" onsubmit={(e) => { e.preventDefault(); rollTyped(); }}>
        <input
          class="min-w-0 flex-1 font-mono text-sm"
          type="text"
          bind:value={typed}
          placeholder="Type a roll: d20+5 or (1d6+2)+(3d4+4)"
          aria-label="Type a roll"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          aria-invalid={typed.trim() !== '' && !typedGroups}
        />
        <button type="submit" class="btn text-xs" aria-label="Roll typed dice" disabled={!typedGroups || rolls.busy}>Go</button>
      </form>
      <div class="grid grid-cols-3 gap-2" hidden={!trayOpen}>
        {#each DICE as sides (sides)}
          <div class="flex items-center overflow-hidden rounded-sm border border-ink/30">
            <button type="button" class="px-1.5 py-0.5 text-sm hover:bg-ink/10 disabled:opacity-30" aria-label="Remove a d{sides}" disabled={(counts[sides] ?? 0) <= -MAX_COUNT} onclick={() => bump(sides, -1)}>−</button>
            <span class="min-w-5 text-center text-sm font-semibold tabular-nums" aria-label="{counts[sides] ?? 0} d{sides}">{counts[sides] ?? 0}</span>
            <button type="button" class="px-1.5 py-0.5 text-sm hover:bg-ink/10 disabled:opacity-30" aria-label="Add a d{sides}" disabled={(counts[sides] ?? 0) >= MAX_COUNT} onclick={() => bump(sides, 1)}>+</button>
            <button type="button" class="flex-1 self-stretch text-left border-l border-ink/30 px-1.5 py-0.5 text-sm font-bold hover:bg-ink/10 disabled:opacity-50" aria-label="Roll one d{sides}" title="Roll one d{sides}" disabled={rolls.busy} onclick={() => quickRoll(sides)}>d{sides}</button>
          </div>
        {/each}
        <div class="flex items-center overflow-hidden rounded-sm border border-ink/30" role="group" aria-label="Custom die">
          <button type="button" class="px-1.5 py-0.5 text-sm hover:bg-ink/10 disabled:opacity-30" aria-label="Remove a custom die" disabled={customCount <= -MAX_COUNT} onclick={() => (customCount = Math.max(-MAX_COUNT, customCount - 1))}>−</button>
          <span class="min-w-5 text-center text-sm font-semibold tabular-nums" aria-label="{customCount} custom die">{customCount}</span>
          <button type="button" class="px-1.5 py-0.5 text-sm hover:bg-ink/10 disabled:opacity-30" aria-label="Add a custom die" disabled={customCount >= MAX_COUNT} onclick={() => (customCount = Math.min(MAX_COUNT, customCount + 1))}>+</button>
          <button
            type="button"
            class="self-stretch text-left border-l border-ink/30 px-1.5 py-0.5 text-sm font-bold hover:bg-ink/10 disabled:opacity-50"
            aria-label="Roll one custom die"
            title="Roll one die with the sides typed here"
            disabled={rolls.busy || !customOk}
            onclick={() => customSides && quickRoll(customSides)}>d</button>
          <input
            class="w-0 min-w-0 flex-1 border-0 border-l border-ink/30 bg-field px-1 py-0.5 text-sm font-bold tabular-nums placeholder:text-[0.65rem] placeholder:font-normal placeholder:opacity-60"
            type="number"
            min="2"
            max="1000"
            placeholder="sides"
            bind:value={customSides}
            aria-label="Custom die sides"
            title="Type the number of sides (rolled instantly, no 3D)"
          />
        </div>
        <div class="flex items-center justify-end gap-1.5">
          <label class="flex items-center gap-1 text-sm">
            +
            <input class="w-12 text-right" type="number" bind:value={modifierInput} aria-label="Modifier" />
          </label>
          <button type="button" class="btn text-xs" disabled={!hasPending} onclick={addModifier} title="Add these dice as a group with this modifier">Add</button>
        </div>
      </div>
      <div class="flex items-center gap-2" hidden={!trayOpen}>
        <span class="min-w-0 flex-1 truncate font-mono text-xs opacity-70" title={expression}>{expression || 'Choose dice above'}</span>
        <button type="button" class="btn text-xs" disabled={!all.length && !modifierInput} onclick={resetTray}>Reset</button>
        <button type="button" class="btn-primary text-sm" disabled={!notation || rolls.busy} onclick={rollTray}>Roll</button>
      </div>
    </div>
  </aside>
{/if}
