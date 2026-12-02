<script lang="ts">
  import { loadDb, type DbKind } from '../../lib/db';
  import { COMPENDIUM_KINDS, compendiumEntries, searchCompendium, type CompendiumEntry } from '../../lib/db/compendium';
  import Modal from '../../lib/ui/Modal.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';

  // Look anything up in the bundled rules data: spells, feats, traits, items, classes,
  // archetypes, races, buffs, companions and evolutions. Each data file loads the first
  // time its kind is searched.
  let query = $state('');
  /** Kinds left out of the search; none by default. */
  let off = $state<DbKind[]>([]);
  const kinds = $derived(COMPENDIUM_KINDS.filter((k) => !off.includes(k.kind)));
  const toggle = (kind: DbKind) => (off = off.includes(kind) ? off.filter((k) => k !== kind) : [...off, kind]);

  let sets = $state<Partial<Record<DbKind, CompendiumEntry[]>>>({});
  let loading = $state(0);
  let failed = $state<string[]>([]);
  const ready = $derived(query.trim().length >= 2);
  // Load what the search needs once there is something to search for.
  $effect(() => {
    if (!ready) return;
    for (const { kind, label } of kinds) {
      if (sets[kind] || failed.includes(label)) continue;
      // Marked at once so the same file isn't asked for twice.
      sets[kind] = [];
      loading++;
      loadDb(kind)
        .then((data) => (sets[kind] = compendiumEntries(kind, data)))
        .catch(() => (failed = [...failed, label]))
        .finally(() => loading--);
    }
  });
  const results = $derived(ready ? searchCompendium(kinds.map((k) => sets[k.kind] ?? []), query) : []);

  let shown = $state<CompendiumEntry | null>(null);
  let open = $state(false);
  function show(e: CompendiumEntry) {
    shown = e;
    open = true;
  }
</script>

<Section id="settings-compendium" title="Compendium">
  {#snippet info()}
    <p>Search all the rules data that comes with the sheet. Results are matched by name; pick one to read it in full. Nothing here changes your character: add spells, feats, traits and gear from their own sections.</p>
    <InfoTips
      tips={[
        ['Kind buttons', 'Leave a kind out of the search, or bring it back. All kinds are searched to begin with.'],
        ['Class feature / Archetype feature', 'Features are found by their own name too, with the class or archetype they belong to.'],
      ]}
    />
  {/snippet}
  <div class="flex flex-col gap-2">
    <input type="search" class="h-8 w-full text-base" bind:value={query} placeholder="Search spells, feats, traits, items, classes, races…" aria-label="Search the compendium" />
    <div class="flex flex-wrap gap-1" role="group" aria-label="Kinds to search">
      {#each COMPENDIUM_KINDS as k (k.kind)}
        <button type="button" class={['chip cursor-pointer text-xs', { 'opacity-40': off.includes(k.kind) }]} aria-pressed={!off.includes(k.kind)} onclick={() => toggle(k.kind)}>{k.label}</button>
      {/each}
    </div>
    {#if failed.length}<p class="text-sm text-accent">Could not load: {failed.join(', ')}.</p>{/if}
    {#if !ready}
      <p class="text-sm italic opacity-60">Type at least two letters.</p>
    {:else if !results.length}
      <p class="text-sm italic opacity-60">{loading ? 'Loading…' : 'Nothing found.'}</p>
    {:else}
      <ul class="grid max-h-[32rem] gap-x-4 overflow-y-auto sm:grid-cols-2" aria-label="Search results">
        {#each results as e, i (i)}
          <li class="border-b border-ink/10">
            <button type="button" class="flex w-full flex-col items-start px-1 py-1 text-left hover:bg-ink/5" onclick={() => show(e)}>
              <span class="flex w-full items-baseline gap-2">
                <span class="min-w-0 flex-1 truncate font-semibold">{e.name}</span>
                <span class="field-label shrink-0">{e.label}</span>
              </span>
              {#if e.meta}<span class="w-full truncate text-xs opacity-70">{e.meta}</span>{/if}
              {#if e.summary}<span class="line-clamp-2 text-xs opacity-80">{e.summary}</span>{/if}
            </button>
          </li>
        {/each}
      </ul>
      {#if loading}<p class="text-xs italic opacity-60">Still loading more…</p>{/if}
    {/if}
  </div>
</Section>

<Modal bind:open title={shown?.name ?? ''} subtitle={shown ? [shown.label, shown.meta].filter(Boolean).join(' · ') : ''} width="max-w-2xl max-sm:h-dvh max-sm:max-h-none">
  {#if shown}
    {#if shown.summary && shown.summary !== shown.text}<p class="text-sm italic">{shown.summary}</p>{/if}
    {#if shown.facts.length}
      <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
        {#each shown.facts as [label, value] (label)}
          <dt class="field-label self-baseline">{label}</dt>
          <dd>{value}</dd>
        {/each}
      </dl>
    {/if}
    {#if shown.text}<p class="text-sm whitespace-pre-line">{shown.text}</p>{/if}
    {#if shown.parts.length}
      <dl class="flex flex-col gap-1.5 text-sm">
        {#each shown.parts as p, i (i)}
          <div>
            <dt class="font-semibold">{p.name}</dt>
            <dd class="whitespace-pre-line opacity-80">{p.text}</dd>
          </div>
        {/each}
      </dl>
    {/if}
    {#if shown.source}<p class="text-xs opacity-60">Source: {shown.source}</p>{/if}
  {/if}
</Modal>
