# Plans

Work that is designed but not built yet. Each plan says what exists today, what to build, where the data comes from, and what to check before starting. Build order is at the end.

Ground rules that apply throughout (from CLAUDE.md): the character stores inputs only, `derive()` computes every number, picked database entries are copied into the character, and the stacking engine handles every bonus. When automation isn't reliable, prefer a clear manual path over guessing.

---

## 1. Abilities & Consumables: fill it in automatically

**Today.** Special Abilities is a hand-entered list. Each entry has a name, a source, use counters (max can be a formula, per round/day/…) and notes. Two things now feed it: the race dialog adds racial traits with uses per day (aasimar daylight 1/day), and the class progression dialog adds features to Class Abilities only. Separately, Readiness has **Resources**: named pools (grit, panache, arcane pool, ki) with a formula max and a used count.

**Goal.** Players rarely type a limited-use ability or forget a consumable. The section becomes the one place to see "what can I still use today".

**Pools and abilities stay separate.** A pool is a shared budget; an ability is something you do. Ki pool, arcane pool, grit, panache, phrenic pool, burn and the like are **Resources** (Readiness), never Special Abilities. The abilities that spend them (ki strike's extra attack, abundant step, magus arcana, deeds) are Special Abilities that *cost* points from a pool instead of carrying their own counter. Abilities with their own budget (rage rounds, channel energy, bombs, lay on hands, wild shape, Stunning Fist) keep their use counters as today. One pool, one count, many spenders.

### 1.0 Pool costs

**Shipped.** `SpecialAbility.costs: PoolCost[]` (`{ resourceId, amount }`). A cost row shows the pool and what's left ("2 Ki · 3/5 left") with a Use button (off when the pool can't cover it), spending through `rules/pools.ts`. Edit mode picks the pool from `c.resources`; a deleted pool shows as "missing pool". "New day" also refills Resources. The rename ships with 1b, and `Resource.origin` with 1a.

### 1a. Class features and feats with uses

**Shipped.** The importer copies Foundry's `system.uses` onto `DbClassFeature.uses` / `DbFeat.uses` (`rules/usesFormula.ts` translates `@class.unlevel` to a `@class.level` placeholder, `@abilities.x.mod` to `@x.mod`, `@attributes.hd.total` to `@level`; 5 formulas didn't translate and were dropped). Pool features (ki pool, arcane pool, grit, panache, inspiration…) are tagged `pool` and go to Resources. Coverage: 70 base-class features (11 pools), 6 archetype features, 13 feats (Stunning Fist curated). `SpecialAbility.origin` / `Resource.origin` record where they came from. The progression dialog shows the current uses with "+ Resources" or "+ Abilities & Consumables"; the level-up checklist shows "uses now …" with "+ track uses"; picking a feat with uses adds its tracker; removing a class offers (in the toast) to remove its abilities and pools.

- **Not done.** Spenders aren't linked to their pool automatically: the packs carry no machine-readable link from ki powers or deeds to the pool, so the player adds the cost (1.0).

### 1b. Consumables (wands, scrolls, potions, flasks)

**Shipped.** The section is now **Abilities & Consumables** (id `special` and `specialAbilities` unchanged). `Item.consumable: '' | 'charges' | 'quantity'` is set when an item is picked (spell-built wands by charge, potions and scrolls by count, plus remedies and a curated list of alchemical gear in `rules/consumables.ts`), inferred for existing gear by migration 16, and editable as "Used up" in Equipment's edit mode. The gear picker now finds alchemical items the data files under weapons (alchemist's fire, acid, holy water). A Consumables group derives its rows from items on the character (bag of holding included, away items not); Use spends a charge or one from the stack on the item itself. An empty stack offers "Remove from gear"; an empty wand stays, dimmed.

- **Shipped with 3.** "Use + on" for a potion, scroll or wand of a buff spell.

### 1c. Abilities granted by items (bag of tricks, key of the second vault)

- An item can carry linked special abilities: `SpecialAbility.origin = { kind: 'item', ref: itemId }`. The ability shows only while the item is carried (equipped, for slotted items). Selling or removing the item removes the ability after a confirmation.
- **Data.** Foundry items with `system.uses` (charges/day) or actions give a first pass. Anything else gets a manual "+ Special ability from this item" button in Equipment's edit mode.
- **Check first.** Whether the Foundry items pack has `uses` for the common cases (bag of tricks, wand-like rods, stones). If coverage is poor, ship the manual button alone.

### 1d. Situational bonuses (not macros)

**Shipped.** `Character.situational` and `Macro.situational` hold `SituationalNote { key, text, source }`. `derive()` groups them under `d.notes` (and `SkillDerived.notes`); stats mark them † and list them in their tooltip and roll log, never in the total. Each section has a Situational list beside its bonus list. Races fill them from Foundry's `contextNotes` (`DbRace.notes`, dropped with replaced traits); Bless and Inspire Courage carry theirs as macro notes.

- **Still to do.** Items carrying notes while worn (a cloak's "+5 vs. cold"), alongside item-granted abilities (1c).

---

## 2. Items: deeper equipment support

### 2a. Magical items and auras

**Shipped.** `Item.aura: { school, cl }` (shown while `magic`); strength is derived from the caster level in `rules/items.ts` (faint 5th or lower, moderate 6th–11th, strong 12th–20th, overwhelming 21st+). The importer copies Foundry's aura school and caster level onto `DbItem.aura` (251 items), and spell-built potions, scrolls and wands take the spell's school and caster level. Equipment's edit mode has Ch., Aura and CL on the Magic line. Magic Items shows each item's aura and an Auras list by school of every magic item on the character.

### 2b. Selling and stashing

**Shipped.** `rules/selling.ts` prices a sale (half value; full for `Item.tradeGood`, set when a trade good is picked or ticked in edit mode; a wand by its share of 50 charges) and adds the gp to carried coins as gp/sp/cp. The Sell dialog asks how many from a stack and whether a container's contents go too (otherwise they fall out and stay). It's reached from the row's "gp" button in edit mode or its ⋯ menu outside it (which also toggles Away), and the toast offers Undo. Weapons and armor have `notCarried` (Away in edit mode): their weight stops counting, and stashing armor unequips it and keeps it off.

- **Still to do.** Removing an item-linked macro or special ability with a sold item waits on those links (2d, 1c).

### 2c. Weapons and armor in Equipment

**Shipped.** Equipment lists weapons and armor under the gear as read-only rows (derived from `c.weapons` and `c.armor`, full value shown). A name jumps to Offense or Defense for editing (`ui/goToSection.ts`); the row's ⋯ menu sells (half the full value, via `sellGear`), stashes and hides them.

### 2d. Effects that become macros

- Item effects (shipped) are always-on while equipped. Activated items (boots of speed, a potion of bull's strength) need on/off.
- Give an item effect an `activated` flag. Activated effects create a linked macro (`Macro.origin = { kind: 'item', ref }`) in the Macros section, where it's toggled as usual. It switches off when the item is unequipped or used up, and is removed with the item.
- The macro compendium (4) supplies the effects for potion and wand spells.

### 2e. Ammunition cost and weight

- `AmmoEntry` gains `price` and `weight` per piece. The weapon ammo picker offers ammunition from the items data ("Arrows (20)" → per-piece price and weight).
- Ammo adds to weight and value totals, and spending ammo with − lowers both, so wealth stays honest without manual edits.
- Masterwork and magic ammunition (+1 arrows) cost per piece. Reuse `rules/gear.ts` with ammo rates (masterwork +6 gp per piece; enhancement per the magic weapon table divided by 50).
- **Check first.** The ammunition entries and their unit counts in `items.json`.

### 2f. Hardness and hit points

- Weapons, armor and gear get `hardness`, `hp` (max) and `damage`. Defaults come from the core rulebook's table by material and item type (light blade, one-handed blade, two-handed blade, armor by AC bonus, shields by type). Enhancement adds +2 hardness and +10 hp per point.
- **Broken.** Below half hp an item is broken, and `derive()` applies it:
  - Weapons: −2 attack and damage, and they only threaten on a natural 20, with a ×2 multiplier.
  - Armor and shields: half the AC bonus and twice the armor check penalty.
- A small hp tracker shows in edit mode, or whenever an item is damaged.
- **Depends on** special materials (2g) for the hardness and hp of mithral, adamantine and the like.

### 2g. Special materials

- `material: string` on weapons and armor, from a curated table in `rules/materials.ts`:
  - Mithral, adamantine, darkwood, cold iron, alchemical silver and dragonhide.
  - Each lists its effects: weight multiplier; armor check penalty, Max Dex and spell failure changes; armor category step; hardness and hp; and tags that overcome damage reduction.
  - Each lists its costs by item type: flat, per category, or per pound.
- `derive()` computes the effective values (weight, Max Dex, check penalty, spell failure, the armor category used for speed) and adds the material cost to `gearValue()`.
- "Custom" leaves everything manual, with notes as the escape hatch.
- **Check first.** Every cost and effect against the SRD before writing the table, and add a unit test per material.

---

## 3. Spells: a macro compendium

**Shipped.** The importer builds `public/data/buffs.json` (282 buffs from the system `buffs` pack, pf-content's `pf-buffs` and the archetypes module): changes become effects on app bonus keys (`@item.level` → `@cl`; `clamp` joined the evaluator), context notes become situational notes, and what the sheet can't apply (fly speed, darkvision, formulas with conditionals) is kept as readable text. Haste's speed and Ant Haul's capacity map to `speed` and `capacity.mult`. `rules/buffMacros.ts` copies a buff in as an editable macro (duration and anything not applied go in its notes). Macros has "Find buff"; a spell in the Spells tab with a matching buff shows "+ Macro"; a potion, scroll or wand of a buff spell shows "Use + on" under Abilities & Consumables, which spends one and switches the macro on (added at the item's caster level when the sheet has none).

- **Not done.** A rounds/minutes duration counter on macros (optional in the plan).

---

## Build order

1. **Item effects becoming macros (2d).**
2. **Ammunition (2e).**
3. **Special materials (2g), then hardness and hit points (2f).**
4. **Item-granted abilities (1c).** Last, because coverage depends on what the items data turns out to have.
