<script lang="ts" module>
  import type { ArmorPiece, Item, Weapon } from '../../lib/model/types';

  /** What the dialog edits: gear from Equipment, or a weapon or armor piece. */
  export type SettingsTarget = { kind: 'item'; item: Item } | { kind: 'weapon'; piece: Weapon } | { kind: 'armor'; piece: ArmorPiece };
</script>

<script lang="ts">
  import { make } from '../../lib/model/defaults';
  import { BONUS_TYPES, MAGIC_SLOTS } from '../../lib/model/types';
  import { isMasterwork, plainPrice, priceBonus } from '../../lib/rules/gear';
  import { unitValue } from '../../lib/rules/items';
  import SpecialsEditor from './SpecialsEditor.svelte';
  import { BONUS_KEYS, KEY_LABELS } from '../../lib/rules/keys';
  import { AURA_SCHOOLS, auraStrength, auraText } from '../../lib/rules/items';
  import { addItemAbility, itemAbilities, syncItemMacro } from '../../lib/rules/itemMacros';
  import { MATERIALS, materialOptions } from '../../lib/rules/materials';
  import { app } from '../../lib/state.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import Select, { opts } from '../../lib/ui/Select.svelte';
  import { goToSection } from '../../lib/ui/goToSection';

  // Everything about a piece of gear beyond its row in Equipment: where it is kept, how it
  // is used up, and (for magic items) its aura, slot and effects. Opened from the gear icon.
  interface Props {
    target: SettingsTarget | null;
  }
  let { target = $bindable() }: Props = $props();

  const c = $derived(app.char);
  const d = $derived(app.d);
  let open = $state(false);
  $effect(() => {
    if (target) open = true;
  });
  $effect(() => {
    if (!open) target = null;
  });
  // The thing may be sold or removed while the dialog is open.
  const it = $derived(target?.kind === 'item' && c.items.includes(target.item) ? target.item : null);
  const weapon = $derived(target?.kind === 'weapon' && c.weapons.includes(target.piece) ? target.piece : null);
  const armor = $derived(target?.kind === 'armor' && c.armor.includes(target.piece) ? target.piece : null);
  const piece = $derived(weapon ?? armor);
  /** Weapons that fire this ammunition. */
  const usedBy = $derived(it ? c.weapons.filter((w) => w.ammoIds.includes(it.id)).map((w) => w.name || 'Weapon') : []);
  const title = $derived(it ? it.name || 'Item' : piece ? piece.name || (weapon ? 'Weapon' : 'Armor') : 'Item');

  /** The item and everything inside it: none of these can hold it. */
  function descendants(id: string): Set<string> {
    const out = new Set<string>([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const x of c.items)
        if (x.containerId && out.has(x.containerId) && !out.has(x.id)) {
          out.add(x.id);
          grew = true;
        }
    }
    return out;
  }
  const containerOptions = $derived.by(() => {
    if (!it) return [];
    const inside = descendants(it.id);
    return [{ value: null, label: 'Not in a container' }, ...c.items.filter((k) => k.isContainer && !inside.has(k.id)).map((k) => ({ value: k.id, label: k.name || 'Container' }))];
  });

  const TIPS = [
    ['Kept in', 'The container this item is inside.'],
    ['Container', 'The item can hold other items.'],
    ['Weightless', 'Its contents weigh nothing (bag of holding).'],
    ['Away', 'Not on the character (mount, camp, home); its weight does not count.'],
    ['Trade good', 'Gems, spices and ingots sell for their full value, not half.'],
    ['Used up', 'The item is used up as it is used: listed under Abilities & Consumables with a Use button.'],
    ['Charges', 'Charges left (wands, staves).'],
    ['+ Special ability', "Adds a limited-use power of the item (bag of tricks, a ring's daily spell), tracked under Abilities & Consumables while the item is on you."],
    ['Magic', 'A magic item: set its aura, slot and effects.'],
    ['Aura', 'Aura school, as detect magic reads it.'],
    ['CL', "Caster level; the aura's strength follows from it (faint, moderate, strong or overwhelming)."],
    ['Slot', 'Where it is worn. Equipped items with a slot are listed under Magic Items.'],
    ['Applies to', 'What an effect changes. A key shown in the accent color is unknown and does nothing.'],
    ['Switched', 'Only while switched on (boots of speed): a macro for this item toggles the effect, instead of it always applying while worn.'],
    ['Suppress', 'Keeps the effect on the item but stops it applying.'],
    ['Ammunition', 'Arrows, bolts and bullets: priced per piece like a weapon, and weapons in Offense can be linked to the stack to spend from it.'],
    ['Special abilities', 'Flaming, keen, fortification… Most are priced as extra enhancement (a +1 flaming sword costs as a +2 weapon); a few have a flat price. Abilities that add damage dice add an Extra damage row to the weapon; keen doubles its threat range.'],
    ['Masterwork', 'Enhanced gear and some special materials are always masterwork, so the box is locked on.'],
    ['Value', 'The full value of one, with masterwork, enhancement and material included.'],
  ] as const;
</script>

<Modal bind:open {title} subtitle={it ? 'Item settings' : weapon ? 'Weapon settings' : 'Armor settings'} width="max-w-lg max-sm:h-dvh max-sm:max-h-none">
  {#snippet info()}
    <p>Settings that don't fit on the item's row. Changes apply as you make them.</p>
    <InfoTips tips={TIPS} />
  {/snippet}
  {#if it}
    <fieldset class="item-group">
      <legend>Where it is</legend>
      <label class="field">
        <Select bind:value={it.containerId} options={containerOptions} aria-label="Inside container" />
        <span class="field-label">Kept in</span>
      </label>
      <div class="flex flex-wrap gap-x-4 gap-y-2">
        <label class="check" title="Is a container"><input type="checkbox" bind:checked={it.isContainer} />Container</label>
        {#if it.isContainer}
          <label class="check" title="Contents weigh nothing (bag of holding)"><input type="checkbox" bind:checked={it.weightless} />Weightless</label>
        {/if}
        <label class="check" title="Not on the character (mount, camp, home)"><input type="checkbox" bind:checked={it.notCarried} />Away</label>
        <label class="check" title="Trade goods (gems, spices, ingots) sell for their full value, not half"><input type="checkbox" bind:checked={it.tradeGood} />Trade good</label>
      </div>
    </fieldset>

    <fieldset class="item-group">
      <legend>Uses</legend>
      <div class="grid grid-cols-2 gap-2">
        <label class="field" title="Used up as it's used: listed under Abilities & Consumables with a Use button">
          <Select
            bind:value={it.consumable}
            options={[
              { value: '' as const, label: 'Not used up' },
              { value: 'quantity' as const, label: 'One at a time' },
              { value: 'charges' as const, label: 'By charge' },
            ]}
            aria-label="Used up"
          />
          <span class="field-label">Used up</span>
        </label>
        {#if it.magic || it.consumable === 'charges'}
          <label class="field" title="Charges left (wands, staves)">
            <NumInput bind:value={it.charges} aria-label="{it.name || 'Item'} charges" />
            <span class="field-label">Charges</span>
          </label>
        {/if}
      </div>
      {#if itemAbilities(c, it).length}
        <p class="text-sm opacity-70" title="Shown under Abilities & Consumables while the item is on you (worn, if it has a slot)">Grants {itemAbilities(c, it).map((a) => a.name).join(', ')}</p>
      {:else}
        <button
          type="button"
          class="add-btn"
          title="A limited-use power of this item (bag of tricks, a ring's daily spell): tracked under Abilities & Consumables while the item is on you"
          onclick={() => {
            addItemAbility(c, it);
            app.notify(`Added ${it.name || 'the item'}'s power to Abilities & Consumables: set its uses there.`);
          }}>+ Special ability</button
        >
      {/if}
    </fieldset>

    <fieldset class="item-group">
      <legend>
        <label class="check" title="Arrows, bolts, bullets: priced per piece like a weapon; weapons in Offense can link to it">
          <input type="checkbox" checked={!!it.ammo} onchange={(ev) => (it.ammo = ev.currentTarget.checked ? make.ammo() : null)} />Ammunition
        </label>
      </legend>
      {#if it.ammo}
        {@const ammo = it.ammo}
        <div class="grid grid-cols-[3.5rem_minmax(0,1fr)_4rem_4.5rem] gap-2">
          <Field label="Enh"><NumInput bind:value={ammo.enhancement} signed aria-label="Enhancement" title="Enhancement bonus (+1 arrows): +40 gp × bonus² a piece" /></Field>
          <Field label="Material">
            <Select bind:value={ammo.material} options={materialOptions('ammo')} aria-label="Special material" title={ammo.material ? MATERIALS[ammo.material].summary : 'Special material (cold iron, alchemical silver, adamantine…)'} />
          </Field>
          <Field label="Wt ea."><NumInput bind:value={it.weight} aria-label="Weight of one in lb" title="Weight of one piece in lb (an arrow is 0.15)" /></Field>
          <Field label="gp ea.">
            <NumInput bind:value={() => unitValue(it), (v) => (it.price = plainPrice(v, { ...ammo, price: it.price, weight: it.weight }, 'ammo'))} aria-label="Value of one in gp" title="The full value of one piece; typing sets the plain price underneath" />
          </Field>
        </div>
        <label class="check" title="Masterwork: +6 gp a piece (enhanced ammunition always is)">
          <input type="checkbox" disabled={ammo.enhancement > 0 || !!(ammo.material && MATERIALS[ammo.material].masterwork)} bind:checked={() => isMasterwork(ammo), (v) => (ammo.masterwork = v)} aria-label="Masterwork" />Masterwork
        </label>
        <span class="field-label">Special abilities{priceBonus(ammo) > ammo.enhancement ? ` · priced as +${priceBonus(ammo)}` : ''}</span>
        <SpecialsEditor bind:specials={ammo.specials} what="ammo" />
        {#if usedBy.length}<p class="text-xs opacity-70">Used by {usedBy.join(', ')}.</p>{:else}<p class="text-xs opacity-70">Link it to a ranged weapon in Offense to spend from this stack.</p>{/if}
      {/if}
    </fieldset>

    <fieldset class="item-group">
      <legend><label class="check" title="A magic item: set its aura, slot and effects"><input type="checkbox" bind:checked={it.magic} />Magic</label></legend>
      {#if it.magic}
        <div class="grid grid-cols-[1fr_4rem_1fr] gap-2">
          <label class="field" title="Aura school, as detect magic reads it">
            <input list="aura-schools" bind:value={it.aura.school} placeholder="school" aria-label="Aura school" />
            <span class="field-label">Aura</span>
          </label>
          <label class="field" title="Caster level; the aura's strength follows from it{auraText(it.aura) ? ` (${auraText(it.aura)})` : ''}">
            <NumInput bind:value={it.aura.cl} aria-label="Caster level" />
            <span class="field-label">CL{auraStrength(it.aura.cl) ? ` · ${auraStrength(it.aura.cl)}` : ''}</span>
          </label>
          <label class="field">
            <Select bind:value={it.slot} options={[{ value: '' as const, label: 'No slot' }, ...opts(MAGIC_SLOTS)]} aria-label="Magic item slot" />
            <span class="field-label">Slot</span>
          </label>
        </div>
        <div class="flex flex-col gap-2">
          <span class="field-label">Effects while equipped</span>
          {#each it.effects as e, i (e.id)}
            <div class="flex flex-col gap-1 rounded-sm border border-ink/20 p-1.5" role="group" aria-label="Effect {i + 1}">
              <div class="grid grid-cols-[3.25rem_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-1">
                <NumInput bind:value={e.value} signed aria-label="Effect value" />
                <Select bind:value={e.type} options={opts(BONUS_TYPES)} aria-label="Bonus type" />
                <input class="min-w-0" list="item-effect-keys" bind:value={e.key} aria-label="Applies to" title={KEY_LABELS[e.key] ?? 'Unknown key'} class:text-accent={!KEY_LABELS[e.key]} />
                <button
                  type="button"
                  class="icon-btn text-accent"
                  aria-label="Remove effect"
                  onclick={() => {
                    it.effects.splice(i, 1);
                    syncItemMacro(c, it);
                  }}>✕</button
                >
              </div>
              <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span class="min-w-0 flex-1 truncate text-xs opacity-70">{KEY_LABELS[e.key] ?? 'Unknown key: does nothing'}</span>
                <label class="check" title="Only while switched on (boots of speed): a macro for this item toggles it, instead of it always applying while worn">
                  <input
                    type="checkbox"
                    checked={!!e.activated}
                    onchange={(ev) => {
                      e.activated = ev.currentTarget.checked;
                      syncItemMacro(c, it);
                    }}
                    aria-label="Switched on and off"
                  />Switched
                </label>
                <label class="check" title="Suppressed: the effect stays on the item but gives nothing">
                  <input type="checkbox" checked={!!e.suppressed} onchange={(ev) => (e.suppressed = ev.currentTarget.checked)} aria-label="Suppress effect" />Suppress
                </label>
              </div>
            </div>
          {/each}
          <button type="button" class="add-btn" title="A bonus this item gives while equipped (applied through the usual stacking rules)" onclick={() => it.effects.push(make.itemEffect())}>+ Effect</button>
        </div>
      {/if}
    </fieldset>
  {:else if piece}
    {@const kind = weapon ? 'weapon' : 'armor'}
    <fieldset class="item-group">
      <legend>Make</legend>
      <div class="grid grid-cols-[4rem_1fr] gap-2">
        <Field label="Enh"><NumInput bind:value={piece.enhancement} signed aria-label="Enhancement" title="Enhancement bonus" /></Field>
        <Field label="Material">
          <Select bind:value={piece.material} options={materialOptions(weapon ? 'weapon' : armor!.kind)} aria-label="Special material" title={piece.material ? MATERIALS[piece.material].summary : 'Special material'} />
        </Field>
      </div>
      <label class="check" title={piece.enhancement > 0 ? 'Enhanced gear is always masterwork' : 'Masterwork'}>
        <input type="checkbox" disabled={piece.enhancement > 0 || !!(piece.material && MATERIALS[piece.material].masterwork)} bind:checked={() => isMasterwork(piece), (v) => (piece.masterwork = v)} aria-label="Masterwork" />Masterwork
      </label>
      {#if piece.material}<p class="text-xs opacity-70">{MATERIALS[piece.material].summary}</p>{/if}
    </fieldset>
    <fieldset class="item-group">
      <legend>Special abilities{priceBonus(piece) > Math.max(0, piece.enhancement) ? ` · priced as +${priceBonus(piece)}` : ''}</legend>
      <SpecialsEditor bind:specials={piece.specials} what={weapon ? 'weapon' : armor!.kind} {weapon} />
    </fieldset>
    <fieldset class="item-group">
      <legend>Carried</legend>
      <div class="grid grid-cols-3 gap-2">
        <Field label="Qty"><NumInput bind:value={piece.quantity} aria-label="Quantity" /></Field>
        <Field label="Wt ea."><NumInput bind:value={piece.weight} aria-label="Weight of one" /></Field>
        <Field label="gp ea.">
          <!-- Shows the full value; typing sets the plain price underneath. -->
          <NumInput
            bind:value={() => (weapon ? d.weapons[weapon.id]?.value : d.armor[armor!.id]?.value) ?? piece.price, (v) => (piece.price = plainPrice(v, piece, kind))}
            aria-label="Value in gp"
            title="Includes masterwork, enhancement and material"
          />
        </Field>
      </div>
      <div class="flex flex-wrap gap-x-4 gap-y-2">
        <label class="check" title="Stashed (at camp, on a mount): its weight doesn't count">
          <input
            type="checkbox"
            checked={piece.notCarried}
            onchange={(ev) => {
              piece.notCarried = ev.currentTarget.checked;
              if (armor && armor.notCarried) armor.equipped = false;
            }}
          />Away
        </label>
        <label class="check" title="Left off Offense / Defense outside edit mode (and print)"><input type="checkbox" bind:checked={piece.hidden} />Hidden from the sheet</label>
      </div>
    </fieldset>
    <button
      type="button"
      class="btn self-start"
      onclick={() => {
        open = false;
        goToSection(weapon ? 'offense' : 'defense');
      }}>Edit the rest in {weapon ? 'Offense' : 'Defense'}</button
    >
  {:else}
    <p class="text-sm italic opacity-70">This item is no longer on the sheet.</p>
  {/if}
  <datalist id="aura-schools">
    {#each AURA_SCHOOLS as school (school)}<option value={school}></option>{/each}
  </datalist>
  <datalist id="item-effect-keys">
    {#each BONUS_KEYS as k (k.key)}<option value={k.key}>{k.label}</option>{/each}
  </datalist>
</Modal>

<style>
  .item-group {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    border: 1px solid color-mix(in srgb, var(--color-ink) 20%, transparent);
    border-radius: 0.25rem;
    padding: 0.5rem 0.625rem 0.625rem;
  }
  .item-group > legend {
    padding: 0 0.25rem;
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    font-size: 0.875rem;
  }
  .item-group > legend .check {
    font-size: inherit;
  }
</style>
