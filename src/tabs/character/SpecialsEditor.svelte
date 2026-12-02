<script lang="ts">
  import { make } from '../../lib/model/defaults';
  import type { GearSpecial, Weapon } from '../../lib/model/types';
  import { findSpecial, specialDamageType, specialsFor, type SpecialDef, type SpecialFor } from '../../lib/rules/specials';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import Select from '../../lib/ui/Select.svelte';

  // Special abilities on a weapon, armor piece, shield or ammunition: picked from the
  // common ones or typed in. Each is priced as extra enhancement or as a flat amount.
  interface Props {
    specials: GearSpecial[];
    what: SpecialFor;
    /** The weapon they are on: abilities that add damage dice (flaming) add an Extra damage row to it. */
    weapon?: Weapon | null;
  }
  let { specials = $bindable(), what, weapon = null }: Props = $props();

  const library = $derived(specialsFor(what));
  const options = $derived([
    { value: null as string | null, label: 'Add a special ability…' },
    ...library.filter((s) => !specials.some((x) => x.name.trim().toLowerCase() === s.name.toLowerCase())).map((s) => ({ value: s.name as string | null, label: `${s.name} (${s.bonus ? `+${s.bonus}` : `${s.price.toLocaleString()} gp`})`, title: s.summary })),
  ]);
  let picked = $state<string | null>(null);

  function add(def: SpecialDef) {
    specials.push(make.special(def.name, def.bonus, def.price));
    if (weapon && def.damage) weapon.extraDamage.push({ ...make.extraDamage(), dice: def.damage.dice, type: specialDamageType(def), active: !def.damage.conditional });
  }
  function remove(i: number) {
    const def = findSpecial(specials[i].name, what);
    // Its damage dice leave with it.
    if (weapon && def?.damage) weapon.extraDamage = weapon.extraDamage.filter((x) => x.type !== specialDamageType(def));
    specials.splice(i, 1);
  }
</script>

<div class="flex flex-col gap-2">
  {#each specials as s, i (s.id)}
    <div class="grid grid-cols-[minmax(0,1fr)_3.25rem_4.75rem_auto] items-start gap-1" role="group" aria-label={s.name || 'Special ability'}>
      <label class="field">
        <input bind:value={s.name} placeholder="Ability" aria-label="Special ability name" title={findSpecial(s.name, what)?.summary} />
        <span class="field-label">Ability</span>
      </label>
      <label class="field" title="Priced as this much extra enhancement (flaming +1, holy +2); 0 for a flat price">
        <NumInput bind:value={s.bonus} signed aria-label="{s.name || 'Special ability'} bonus equivalent" />
        <span class="field-label">Bonus</span>
      </label>
      <label class="field" title="A flat price in gp instead of a bonus (glamered 2,700)">
        <NumInput bind:value={s.price} aria-label="{s.name || 'Special ability'} flat price" />
        <span class="field-label">Flat gp</span>
      </label>
      <button type="button" class="icon-btn mt-0.5 text-accent" aria-label="Remove {s.name || 'special ability'}" onclick={() => remove(i)}>✕</button>
    </div>
  {/each}
  <div class="flex flex-wrap items-center gap-2">
    <Select
      class="min-w-48 flex-1"
      bind:value={picked}
      {options}
      aria-label="Add a special ability"
      onchange={(name) => {
        const def = library.find((s) => s.name === name);
        if (def) add(def);
        picked = null;
      }}
    />
    <button type="button" class="add-btn" title="An ability that isn't in the list" onclick={() => specials.push(make.special())}>+ Custom</button>
  </div>
</div>
