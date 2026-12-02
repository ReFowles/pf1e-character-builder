<script lang="ts">
  import { crFromLevels, statBlock, statBlockText } from '../../lib/rules/statBlock';
  import { app } from '../../lib/state.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import Section from '../../lib/ui/Section.svelte';

  // The sheet as a Bestiary-style stat block: everything here is read from the other
  // tabs, so it is edited there. Only the challenge rating and creature type are set here.
  const c = $derived(app.char);
  const sb = $derived(statBlock(c, app.d));
  const autoCr = $derived(crFromLevels(c.classes.map((k) => ({ name: k.name, levels: app.d.classLevels[k.id] ?? 0 }))));

  async function copy() {
    try {
      await navigator.clipboard.writeText(statBlockText(sb));
      app.notify('Stat block copied as text.');
    } catch {
      app.notify('Could not copy: the browser blocked the clipboard.');
    }
  }
</script>

<div class="sheet-grid statblock-grid">
  <Section id="statBlock" editable>
    {#snippet info()}
      <p>The character written out as a stat block, the way a Bestiary or adventure prints one. It is built from the rest of the sheet: change a number on its own tab and it changes here.</p>
      <p>Hidden and dropped weapons are left out. Skills list the ones with ranks. Special abilities with notes (Abilities & Consumables on Core) are written out in full at the end.</p>
      <InfoTips
        tips={[
          ['Copy text', 'Copies the stat block as plain text, for notes, a chat or a virtual tabletop.'],
          ['CR (Edit)', 'Challenge rating. Left blank it is worked out from class levels: levels − 1, or levels − 2 when every level is in an NPC class (adept, aristocrat, commoner, expert, warrior).'],
          ['Type (Edit)', 'Creature type and subtype, such as "humanoid (human)", shown after alignment and size.'],
          ['XP', 'The experience award for the challenge rating.'],
        ]}
      />
    {/snippet}
    {#snippet actions()}
      <button type="button" class="head-btn px-2" title="Copy the stat block as plain text" onclick={copy}>Copy text</button>
    {/snippet}
    <EditMode>
      {#snippet children(editing)}
        {#if editing}
          <div class="grid grid-cols-[6rem_minmax(0,1fr)] gap-2 print:hidden">
            <Field label="CR"><input bind:value={c.npc.cr} placeholder={autoCr || '—'} aria-label="Challenge rating" title="Blank works it out from class levels" /></Field>
            <Field label="Type"><input bind:value={c.npc.type} placeholder="humanoid (human)" aria-label="Creature type" /></Field>
          </div>
        {/if}
        <article class="stat-block" aria-label="Stat block">
          <header class="flex items-baseline justify-between gap-3 border-b-2 border-ink pb-0.5 font-display font-bold tracking-wide uppercase">
            <h3 class="min-w-0 text-lg">{sb.name}</h3>
            {#if sb.cr}<span class="shrink-0 text-lg">CR {sb.cr}</span>{/if}
          </header>
          {#if sb.xp !== null}<p><strong>XP {sb.xp.toLocaleString()}</strong></p>{/if}
          {#each sb.intro as l, i (i)}
            <p>{#if l.label}<strong>{l.label}</strong>{' '}{/if}{l.text}</p>
          {/each}
          {#each sb.sections as s (s.title)}
            <h4 class="mt-2 border-y border-ink/60 font-display text-xs font-bold tracking-widest uppercase">{s.title}</h4>
            {#each s.lines as l, i (i)}
              <p class="pl-4 -indent-4">{#if l.label}<strong>{l.label}</strong>{' '}{/if}{l.text}</p>
            {/each}
          {/each}
          {#if sb.abilities.length}
            <h4 class="mt-2 border-y border-ink/60 font-display text-xs font-bold tracking-widest uppercase">Special abilities</h4>
            {#each sb.abilities as a (a.name)}
              <p class="whitespace-pre-line"><strong>{a.name}</strong>{' '}{a.text}</p>
            {/each}
          {/if}
        </article>
      {/snippet}
    </EditMode>
  </Section>
</div>
