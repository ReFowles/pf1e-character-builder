<script lang="ts">
  import { keepSize } from '../../lib/ui/keepSize.svelte';
  import { MYTHIC_PATHS } from '../../lib/model/types';
  import { PATH_HP } from '../../lib/rules/mythic';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import UsesTracker from '../../lib/ui/UsesTracker.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import Select, { opts } from '../../lib/ui/Select.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';

  const m = $derived(app.char.mythic);
  const dm = $derived(app.d.mythic);
</script>

<Section id="mythicOverview">
  {#snippet info()}
    <p><strong>Mythic power</strong> is 3 + 2 × tier ({dm?.powerMax ?? 0}/day). The <strong>surge die</strong> ({dm?.surgeDie ?? '—'}) grows at tiers 4, 7 and 10; each surge upgrade from a feat or ability raises it one step (d6 → d8 → d10 → d12 → 2d8 → 2d10 → 2d12).</p>
    <p><strong>Mythic Paragon</strong>: your tier is considered 2 higher ({dm?.effectiveTier ?? 0}) for the potency of mythic abilities, feats and spells, such as Amazing Initiative. It doesn't unlock abilities or greater spell versions early, add mythic power, or change the surge die.</p>
    <p><strong>Mythic hit points</strong> and ability score increases use your actual tier and first path ({dm?.hp ?? 0} hp).</p>
    <p>A second path from Dual Path only grants access to that path's abilities; record them under Path Abilities.</p>
    <InfoTips tips={[
      ['Surge upgr.', 'Steps the surge die is raised by feats or abilities.'],
      ['Mythic hit points', 'Path hit points per tier × tier, added to max HP.'],
      ['Mythic Paragon', 'Your tier is considered 2 higher for determining the potency of mythic abilities, feats and spells. It doesn\'t grant access to mythic abilities or greater versions of mythic spells at a lower tier than you would normally need, nor does it grant additional uses of mythic power or adjust the dice you roll for your surge.'],
    ]} />
  {/snippet}
  {#snippet actions()}
    <button type="button" class="head-btn" onclick={() => (m.powerUsed = 0)}>New day</button>
  {/snippet}
  <div class="grid grid-cols-[4.5rem_4.5rem_1fr_1fr] gap-2">
    <Field label="Tier">
      <Select bind:value={m.tier} options={opts([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])} aria-label="Tier" />
    </Field>
    <Field label="Surge upgr." class="text-center"><NumInput bind:value={m.surgeUpgrades} title="Steps the surge die is raised by feats or abilities" /></Field>
    <Field label="Path">
      <Select
        bind:value={m.path}
        options={[{ value: '' as const, label: '—' }, ...opts(MYTHIC_PATHS, (p) => `${p[0].toUpperCase() + p.slice(1)} (${PATH_HP[p]} hp/tier)`)]}
        aria-label="Path"
      />
    </Field>
    <Field label="Second path (Dual Path)">
      <Select bind:value={m.secondPath} options={[{ value: '' as const, label: '—' }, ...opts(MYTHIC_PATHS.filter((p) => p !== m.path))]} aria-label="Second path" />
    </Field>
  </div>
  <div class="grid grid-cols-3 gap-1">
    <div class="stat">
      <div class="stat-value text-3xl">{dm?.surgeDie ?? '—'}</div>
      <div class="field-label">Surge die</div>
    </div>
    <div class="stat" title="Path hit points per tier × tier, added to max HP">
      <div class="stat-value text-3xl">+{dm?.hp ?? 0}</div>
      <div class="field-label">Mythic HP</div>
    </div>
    <div class="stat">
      <div class="stat-value text-3xl">{dm ? dm.powerMax - m.powerUsed : 0}<span class="text-sm opacity-60">/{dm?.powerMax ?? 0}</span></div>
      <div class="field-label">Mythic power</div>
    </div>
  </div>
  <label
    class="inline-flex items-center gap-2 self-start text-sm"
    title="Your tier is considered 2 higher for determining the potency of mythic abilities, feats, and spells. This doesn't grant you access to mythic abilities or greater versions of mythic spells at a lower tier than you would normally need to be to get them, nor does it grant you additional uses of mythic power or adjust the dice you roll for your surge."
  >
    <input type="checkbox" bind:checked={m.paragon} /> Mythic Paragon
    {#if m.paragon}<span class="text-xs opacity-70">(tier {dm?.effectiveTier ?? 0} for potency)</span>{/if}
  </label>
  {#if dm}
    <div class="flex flex-wrap items-center gap-2">
      <span class="field-label">Mythic power used today</span>
      <UsesTracker max={dm.powerMax} bind:used={m.powerUsed} label="Mythic power" />
    </div>
  {/if}
  <Field label="Notes"><textarea use:keepSize={"notes"} rows="2" bind:value={m.notes}></textarea></Field>
</Section>
