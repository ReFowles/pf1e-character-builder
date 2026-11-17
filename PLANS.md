# Plans

Work that is designed but not built yet. Each plan says what exists today, what to build, where the data comes from, and what to check before starting. Build order is at the end.

Ground rules that apply throughout (from CLAUDE.md): the character stores inputs only, `derive()` computes every number, picked database entries are copied into the character, and the stacking engine handles every bonus. When automation isn't reliable, prefer a clear manual path over guessing.

---

## 1. Abilities & Consumables: fill it in automatically

**Today.** Special Abilities is a hand-entered list. Each entry has a name, a source, use counters (max can be a formula, per round/day/…) and notes. Two things now feed it: the race dialog adds racial traits with uses per day (aasimar daylight 1/day), and the class progression dialog adds features to Class Abilities only. Separately, Readiness has **Resources**: named pools (grit, panache, arcane pool, ki) with a formula max and a used count.

**Goal.** Players rarely type a limited-use ability or forget a consumable. The section becomes the one place to see "what can I still use today".

**Pools and abilities stay separate.** A pool is a shared budget; an ability is something you do. Ki pool, arcane pool, grit, panache, phrenic pool, burn and the like are **Resources** (Readiness), never Special Abilities. The abilities that spend them (ki strike's extra attack, abundant step, magus arcana, deeds) are Special Abilities that *cost* points from a pool instead of carrying their own counter. Abilities with their own budget (rage rounds, channel energy, bombs, lay on hands, wild shape, Stunning Fist) keep their use counters as today. One pool, one count, many spenders.

### 1.0 Rename the section and link abilities to pools

- **Rename.** "Special Abilities" becomes **"Abilities & Consumables"** once consumables (1b) land, so the title covers both. Keep the section id `special` (saved mobile orders and anchors use it) and the `specialAbilities` field; only the title, help text and hints that name the section change (race dialog, Class Abilities help, CharacterInfo help, walkthrough).
- **Model.** `SpecialAbility` gains `costs: { resourceId: string; amount: number }[]` (empty by default; `normalize()` fills it). An ability can have use counters, pool costs, both (quivering palm: 1/day *and* ki) or neither (at-will spell-like abilities).
- **UI.** A cost row shows the pool's name and what's left ("2 ki · 5/9 left") with a "Use" button that adds `amount` to the resource's `used`; it's disabled when the pool can't cover it. Edit mode picks the pool from `c.resources` and sets the amount. A cost whose resource was deleted shows as "missing pool" rather than vanishing.
- **Derive.** Nothing new to store: what's left is already `d.resources[id] − used`. "New day" in this section also refills pools (Readiness keeps its own "Refill all").
- **Resource origin.** `Resource` gains the same `origin?` as `SpecialAbility` (1a), so an imported ki pool is recognised on re-add and removed with its class.

### 1a. Class features and feats with uses

- **Data.** Foundry class features and feats carry `system.uses` (`maxFormula`, `per`). Extend the importer to copy them onto `DbClassFeature` / `DbFeat` as `uses?: { max: string; per: UsePeriod }`. Translate Foundry formula variables into ours: `@abilities.cha.mod` → `@cha.mod`, `@classes.<tag>.level` → `@class.<id>.level`. Drop (and count as a fallback) any formula that doesn't translate.
- **Pools vs abilities in the data.** A feature is a pool when other features spend from it rather than when it merely has uses. Keep a curated list in the importer (`ki pool`, `arcane pool`, `grit`, `panache`, `phrenic pool`, `burn`, `luck pool`, `inspiration`, `mental focus`…) and tag those entries `pool: true`. Features that spend a pool get `cost?: { pool: string; amount: number }` where the text or Foundry's charge link makes it clear; otherwise leave the cost for the player to set.
- **UI.** The progression dialog's feature panel gets "+ Resources" for pool features and "+ Special Abilities" for features with uses (or a pool cost), beside "Add to Class Abilities". Adding a spender whose pool is already on the sheet links the cost automatically; if the pool is missing, offer to add it too. The level-up checklist suggests new ones ("Rage: now 4 + Con mod + 2/level rounds", "Ki pool: now 7"). The feat picker adds them too (Stunning Fist; Extra Ki raises the pool via a note, not a second pool).
- **Model.** `SpecialAbility` and `Resource` gain `origin?: { kind: 'class' | 'feat' | 'race' | 'item'; ref: string }` so a re-add is recognised ("On the sheet ✓") and a removed class can offer to remove its abilities and pools.
- **Check first.** How many base-class features actually have `uses` in the packs, and how many formulas translate cleanly. Sample rage, channel energy, bombs, lay on hands and wild shape as abilities; ki pool, arcane pool and grit as pools; and see whether ki powers or deeds carry any machine-readable link to their pool (Foundry's `links.charges` is per actor, so the packs may not have it).

### 1b. Consumables (wands, scrolls, potions, flasks)

- **Approach: a linked view, not a copy.** Consumables stay in Equipment, where quantity, value and weight live. The section gets a "Consumables" group that *derives* its rows from carried items. Using one there spends a charge (wand) or lowers the quantity (potion, scroll, alchemist's fire), so there is only ever one count to keep right.
- **Model.** `Item.consumable: '' | 'charges' | 'quantity'`, set when picked. Wands built from a spell are 'charges'; potions, scrolls and anything in the data's consumable/alchemical categories are 'quantity'. A checkbox in Equipment's edit mode lets players mark anything else.
- **UI.** Each row shows the name, what's left (charges or count), a "Use" button, and the spell summary for potions, scrolls and wands. At zero quantity, a row offers "Remove from gear". At zero charges, a wand stays listed (empty wands are sellable) but is dimmed.
- **Later.** "Use" on a potion of a buff spell can switch on its macro (see 3).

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

- **Model.** `Item.magic: boolean` (shipped: it gates Slot and Effects in Equipment's edit mode, and items must be magic to count as worn, effect-giving or listed under Magic Items). Still to do: when it's on, the item gains `aura: { school: string; cl: number }`.
  - Aura *strength* is derived from the caster level: faint 5th or lower, moderate 6th–11th, strong 12th–20th, overwhelming 21st+. It isn't stored.
- **Data.** Foundry items carry aura school and caster level. Import them so a picked item arrives filled in.
- **Magic Items section.** Lists each item's aura ("moderate transmutation, CL 8"). An "Auras" summary at the bottom groups them by school for detect magic.
- Charges move under the Magic checkbox too (slot and effects already have), and the aura fields join them.

### 2b. Selling and stashing

- **Sell.** A row action (edit mode, plus an overflow menu outside it) sells an item at half its value, or full value for trade goods. The gp is added to carried coins and the item is removed (or its quantity reduced, after asking how many). A toast offers Undo for a few seconds.
  - Containers ask whether to sell the contents too.
  - An item-linked macro or special ability is removed with it.
- **Stash.** "Away" (`notCarried`) already exists for gear. Weapons and armor get the same flag. Stashed armor can't be equipped, so stashing unequips it.

### 2c. Weapons and armor in Equipment

- Equipment shows weapons and armor as read-only rows. They are derived from `c.weapons` and `c.armor` and link to Offense / Defense for editing. Their actions are Sell, Stash and Hide, so the gear list and totals show everything owned in one place.
- Weight and value totals already include them. This plan only adds the rows and actions.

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

**Today.** Macros come from a hand-written quick library of about 34 common effects (rage, bless, haste, enlarge person…) or are built by hand.

**Goal.** Any buff, including lesser-used and niche ones, can be added as a macro in a couple of clicks, from the Macros section, a spell in the Spells tab, or a potion, scroll or wand.

- **Data.** The Foundry PF1 system ships a buffs compendium whose entries carry `changes`, the same structure the race importer already maps to app bonus keys. Import it as `public/data/buffs.json`, loaded lazily like the other data files. Each entry has a name, the spell it comes from (when it's a spell), mapped effects, extra damage dice where present, duration text and a summary.
  - Map formulas through the same variable translation as 1a (`@cl`, ability mods).
  - Unmapped targets are counted at import time and kept as note text.
- **UI.**
  - Macros gets a "Find buff" database picker beside the quick library. A picked buff is copied in as a macro (category spell or item), so it's editable and never linked to the data.
  - Spells tab: a spell whose name matches a buff gets a "Make macro" button.
  - Consumables (1b): a potion or wand of a buff spell gets "Use and switch on", which spends one and activates the macro.
- **Optional.** A rounds/minutes duration counter on a macro, cleared by "Reset rounds". It doesn't switch the macro off by itself.
- **Check first.** The buffs pack's size, how many entries have `changes`, and how formula-heavy they are (caster level scaling). If the pack is thin, keep the quick library as the main source and import only what maps cleanly.

---

## Build order

1. **Pool costs (1.0), then the consumables view (1b) with the section rename.** The most player-visible win, and it needs no new data.
2. **Magical checkbox and auras (2a), then selling and stashing (2b), then weapons and armor in Equipment (2c).**
3. **Class and feat uses (1a).** Importer work first, then the dialog buttons.
4. **Macro compendium (3), then item effects becoming macros (2d), then "Use and switch on" for consumables.**
5. **Ammunition (2e).**
6. **Special materials (2g), then hardness and hit points (2f).**
7. **Item-granted abilities (1c).** Last, because coverage depends on what the items data turns out to have.
